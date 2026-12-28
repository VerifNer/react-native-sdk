package com.verifner.reactnative

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapRegionDecoder
import android.graphics.Matrix
import android.graphics.Rect
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.util.concurrent.Executors
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * The Android side of `cropImage` (src/camera/crop.ts): cuts a region of a
 * photo as displayed (EXIF orientation applied), scales it and writes a JPEG
 * to the app's internal cache, which no other app can read. Only the region
 * is decoded, at the smallest power-of-two scale that still covers the
 * output, so a 12 MP shot never sits whole in memory.
 */
class VerifNerImageModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    // One at a time, in order: the clean-up below runs before any crop.
    private val worker = Executors.newSingleThreadExecutor()

    init {
        // Files from an earlier run are never needed again: a flow does not
        // survive the app's process.
        worker.execute { outputDir().listFiles()?.forEach { it.delete() } }
    }

    override fun getName() = "VerifNerImage"

    override fun invalidate() {
        worker.shutdown()
        super.invalidate()
    }

    private fun outputDir(): File = File(context.cacheDir, "verifner").apply { mkdirs() }

    @ReactMethod
    fun crop(uri: String, options: ReadableMap, promise: Promise) {
        worker.execute {
            try {
                promise.resolve(cropNow(uri, options))
            } catch (e: Throwable) {
                promise.reject("crop_failed", e.message ?: e.javaClass.simpleName, e)
            }
        }
    }

    private fun open(uri: String): InputStream =
        if (uri.contains("://")) {
            context.contentResolver.openInputStream(Uri.parse(uri))
                ?: throw IllegalArgumentException("cannot open the photo")
        } else {
            FileInputStream(uri)
        }

    private fun cropNow(uri: String, options: ReadableMap): com.facebook.react.bridge.WritableMap {
        val offset = options.getMap("offset") ?: throw IllegalArgumentException("offset")
        val size = options.getMap("size") ?: throw IllegalArgumentException("size")
        val display = options.getMap("displaySize") ?: throw IllegalArgumentException("displaySize")
        val outW = max(1, display.getDouble("width").roundToInt())
        val outH = max(1, display.getDouble("height").roundToInt())
        val quality = (options.getDouble("quality") * 100).roundToInt().coerceIn(1, 100)
        val withBase64 = options.hasKey("includeBase64") && options.getBoolean("includeBase64")

        val orientation = open(uri).use {
            ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        }
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open(uri).use { BitmapFactory.decodeStream(it, null, bounds) }
        val rawW = bounds.outWidth
        val rawH = bounds.outHeight
        if (rawW <= 0 || rawH <= 0) throw IllegalArgumentException("not an image")

        // The region asked, in the photo as displayed, then in its stored pixels.
        val x = offset.getDouble("x")
        val y = offset.getDouble("y")
        val w = size.getDouble("width")
        val h = size.getDouble("height")
        val a = toStored(x, y, rawW, rawH, orientation)
        val b = toStored(x + w, y + h, rawW, rawH, orientation)
        val region = Rect(
            floor(min(a.first, b.first)).toInt().coerceIn(0, rawW - 1),
            floor(min(a.second, b.second)).toInt().coerceIn(0, rawH - 1),
            ceil(max(a.first, b.first)).toInt().coerceIn(1, rawW),
            ceil(max(a.second, b.second)).toInt().coerceIn(1, rawH),
        )
        if (region.width() <= 0 || region.height() <= 0) throw IllegalArgumentException("empty region")

        // Decode at the coarsest power of two that still covers the output.
        val swapped = orientation in 5..8
        val regionShownW = if (swapped) region.height() else region.width()
        val regionShownH = if (swapped) region.width() else region.height()
        val scale = max(outW.toDouble() / regionShownW, outH.toDouble() / regionShownH)
        var sample = 1
        while (scale * sample * 2 <= 1.0) sample *= 2

        val decoded = open(uri).use { stream ->
            @Suppress("DEPRECATION")
            val decoder = if (Build.VERSION.SDK_INT >= 31) BitmapRegionDecoder.newInstance(stream)
            else BitmapRegionDecoder.newInstance(stream, false)
            try {
                decoder?.decodeRegion(region, BitmapFactory.Options().apply { inSampleSize = sample })
            } finally {
                decoder?.recycle()
            }
        } ?: throw IllegalArgumentException("cannot decode the photo")

        val upright = orient(decoded, orientation)
        if (upright !== decoded) decoded.recycle()
        val out = if (upright.width == outW && upright.height == outH) upright
        else Bitmap.createScaledBitmap(upright, outW, outH, true)
        if (out !== upright) upright.recycle()

        val file = File.createTempFile("crop", ".jpg", outputDir())
        try {
            file.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, quality, it) }
        } finally {
            out.recycle()
        }
        return Arguments.createMap().apply {
            putString("uri", Uri.fromFile(file).toString())
            putInt("width", outW)
            putInt("height", outH)
            putDouble("size", file.length().toDouble())
            if (withBase64) putString("base64", Base64.encodeToString(file.readBytes(), Base64.NO_WRAP))
        }
    }

    companion object {
        /**
         * A point of the photo as displayed, in the stored pixels of a
         * [rawW]×[rawH] file with EXIF [orientation] (1 to 8).
         */
        fun toStored(x: Double, y: Double, rawW: Int, rawH: Int, orientation: Int): Pair<Double, Double> =
            when (orientation) {
                ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> Pair(rawW - x, y)
                ExifInterface.ORIENTATION_ROTATE_180 -> Pair(rawW - x, rawH - y)
                ExifInterface.ORIENTATION_FLIP_VERTICAL -> Pair(x, rawH - y)
                ExifInterface.ORIENTATION_TRANSPOSE -> Pair(y, x)
                ExifInterface.ORIENTATION_ROTATE_90 -> Pair(y, rawH - x)
                ExifInterface.ORIENTATION_TRANSVERSE -> Pair(rawW - y, rawH - x)
                ExifInterface.ORIENTATION_ROTATE_270 -> Pair(rawW - y, x)
                else -> Pair(x, y)
            }

        /** The stored pixels turned the way the photo is displayed. */
        fun orient(bitmap: Bitmap, orientation: Int): Bitmap {
            val m = Matrix()
            when (orientation) {
                ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> m.postScale(-1f, 1f)
                ExifInterface.ORIENTATION_ROTATE_180 -> m.postRotate(180f)
                ExifInterface.ORIENTATION_FLIP_VERTICAL -> m.postScale(1f, -1f)
                ExifInterface.ORIENTATION_TRANSPOSE -> { m.postRotate(90f); m.postScale(-1f, 1f) }
                ExifInterface.ORIENTATION_ROTATE_90 -> m.postRotate(90f)
                ExifInterface.ORIENTATION_TRANSVERSE -> { m.postRotate(90f); m.postScale(1f, -1f) }
                ExifInterface.ORIENTATION_ROTATE_270 -> m.postRotate(270f)
                else -> return bitmap
            }
            return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, m, true)
        }
    }
}

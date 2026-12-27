package com.verifner.reactnative

import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.tech.IsoDep
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The Android side of `readChip` (src/nfc/reader.ts). Waits for the document
 * in reader mode, so the system's own NFC handling (its sound and "new tag"
 * screen) stays out of the way, then reads the chip on a background thread.
 * The reader itself is [ChipReader]: the real one, or a stub when the app did
 * not turn NFC on.
 */
class VerifNerNfcModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()

    /** The `read` call waiting for a document, answered exactly once. Main thread only. */
    private var pending: Promise? = null

    override fun getName() = "VerifNerNfc"

    // NativeEventEmitter asks for these; events go through the device emitter.
    @ReactMethod
    fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) = Unit

    @ReactMethod
    fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Int) = Unit

    private fun adapter(): NfcAdapter? = if (ChipReader.AVAILABLE) NfcAdapter.getDefaultAdapter(context) else null

    @ReactMethod
    fun availability(promise: Promise) {
        val adapter = adapter()
        promise.resolve(if (adapter == null) "unavailable" else if (adapter.isEnabled) "ready" else "disabled")
    }

    // React Native calls modules on its own thread; `pending` and reader mode
    // belong to the main thread, where `finish` also runs.
    @ReactMethod
    fun read(options: ReadableMap, promise: Promise) {
        main.post { startReading(options, promise) }
    }

    private fun startReading(options: ReadableMap, promise: Promise) {
        val activity = context.currentActivity
        val adapter = adapter()
        if (activity == null || adapter == null || !adapter.isEnabled) {
            return promise.reject("unavailable", if (adapter == null) "NFC is not available" else if (activity == null) "No screen to read from" else "NFC is turned off")
        }
        if (pending != null) return promise.reject("busy", "A reading is already in progress")
        val number = options.getString("documentNumber")
        val birth = options.getString("dateOfBirth")
        val expiry = options.getString("dateOfExpiry")
        if (number == null || birth == null || expiry == null) return promise.reject("failed", "documentNumber, dateOfBirth and dateOfExpiry are required")
        val portrait = !options.hasKey("readPortrait") || options.getBoolean("readPortrait")
        pending = promise
        progress("waiting", 0.0)

        // Tags arrive on a binder thread.
        val started = AtomicBoolean(false)
        val callback = NfcAdapter.ReaderCallback { tag: Tag ->
            // Only IsoDep (ISO 14443-4) chips can be travel documents; anything else is ignored and the wait goes on.
            if (!tag.techList.contains(IsoDep::class.java.name) || !started.compareAndSet(false, true)) return@ReaderCallback
            worker.execute {
                try {
                    val chip = ChipReader.read(tag, number, birth, expiry, portrait, ::progress)
                    val b64 = { b: ByteArray -> Base64.encodeToString(b, Base64.NO_WRAP) }
                    finish {
                        it.resolve(
                            Arguments.createMap().apply {
                                putString("sod", b64(chip.sod))
                                putString("dg1", b64(chip.dg1))
                                chip.dg2?.let { dg2 -> putString("dg2", b64(dg2)) }
                                putString("accessProtocol", chip.accessProtocol)
                            },
                        )
                    }
                } catch (e: ChipReadException) {
                    finish { it.reject(e.code, e.message) }
                } catch (e: Exception) {
                    finish { it.reject("failed", e.message ?: e.javaClass.simpleName) }
                }
            }
        }
        val extras = Bundle().apply { putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 250) }
        val flags = NfcAdapter.FLAG_READER_NFC_A or NfcAdapter.FLAG_READER_NFC_B or NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK
        adapter.enableReaderMode(activity, callback, flags, extras)
    }

    @ReactMethod
    fun cancel(promise: Promise) {
        finish { it.reject("cancelled", "The reading was cancelled") }
        promise.resolve(null)
    }

    override fun invalidate() {
        finish { it.reject("cancelled", "The app was closed") }
        worker.shutdownNow()
        super.invalidate()
    }

    private fun progress(step: String, fraction: Double) {
        if (!context.hasActiveReactInstance()) return
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(
            "VerifNerNfcProgress",
            Arguments.createMap().apply {
                putString("step", step)
                putDouble("fraction", fraction)
            },
        )
    }

    /** Answers the pending `read` once, on the main thread, and stops listening for tags. */
    private fun finish(answer: (Promise) -> Unit) {
        main.post {
            val promise = pending ?: return@post
            pending = null
            context.currentActivity?.let { a -> runCatching { NfcAdapter.getDefaultAdapter(a)?.disableReaderMode(a) } }
            answer(promise)
        }
    }
}

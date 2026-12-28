require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

# Native code: the photo crop (ios/VerifNerImage.swift), always built, and the
# NFC chip reader, off by default. An app turns the reader on in its Podfile,
# before `use_native_modules!`:
#   $VerifNerNfcEnabled = true
# (or VERIFNER_NFC=1 in the environment). Off, only a stub is compiled.
nfc_enabled = (defined?($VerifNerNfcEnabled) && $VerifNerNfcEnabled) || ENV["VERIFNER_NFC"] == "1"

Pod::Spec.new do |s|
  s.name         = "VerifNerReactNative"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]
  s.source       = { :git => "https://github.com/VerifNer/react-native-sdk.git", :tag => "v#{s.version}" }
  # CoreNFC passport reading needs iOS 15.
  s.platforms    = { :ios => nfc_enabled ? "15.1" : min_ios_version_supported }
  s.swift_version = "5.9"

  s.source_files = ["ios/*.{h,m,swift}", nfc_enabled ? "ios/nfc/**/*.swift" : "ios/nonfc/**/*.swift"]

  if nfc_enabled
    # ICAO 9303 over CoreNFC: BAC, PACE, secure messaging. MIT.
    s.dependency "NFCPassportReader", "~> 2.1"
  end

  if respond_to?(:install_modules_dependencies, true)
    install_modules_dependencies(s)
  else
    s.dependency "React-Core"
  end
end

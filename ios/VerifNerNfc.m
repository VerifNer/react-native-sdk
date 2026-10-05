#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

// The iOS side of `readChip` (src/nfc/reader.ts). The implementation is in
// ios/nfc (the reader) or ios/nonfc (a stub), chosen by the podspec.
@interface RCT_EXTERN_MODULE(VerifNerNfc, RCTEventEmitter)

RCT_EXTERN_METHOD(availability:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(read:(NSDictionary *)options
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(cancel:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end

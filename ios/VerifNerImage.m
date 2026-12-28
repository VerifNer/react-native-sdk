#import <React/RCTBridgeModule.h>

// The iOS side of `cropImage` (src/camera/crop.ts), in VerifNerImage.swift.
@interface RCT_EXTERN_MODULE(VerifNerImage, NSObject)

RCT_EXTERN_METHOD(crop:(NSString *)uri
                  options:(NSDictionary *)options
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end

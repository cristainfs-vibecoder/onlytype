export function waitForDesktopShaper(api,fonts){
 api.modulesCount++;
 return fonts.initializeDesktopOpenType().then(()=>api._onSuccessLoadModule(),()=>api._onErrorLoadModule());
}

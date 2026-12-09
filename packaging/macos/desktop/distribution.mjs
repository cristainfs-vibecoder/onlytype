// Node 26.0.0 requires macOS 13.5; no Distribution JavaScript is needed.
export const componentPackage = 'OnlyType-component.pkg';
export function distribution(version) {
 return `<?xml version="1.0" encoding="utf-8"?>
<installer-gui-script minSpecVersion="2">
 <title>OnlyType</title>
 <welcome file="welcome.html" mime-type="text/html"/>
 <conclusion file="conclusion.html" mime-type="text/html"/>
 <options customize="never" require-scripts="false" hostArchitectures="arm64"/>
 <domains enable_localSystem="true" enable_anywhere="false" enable_currentUserHome="false"/>
 <volume-check><allowed-os-versions><os-version min="13.5"/></allowed-os-versions></volume-check>
 <choices-outline><line choice="onlytype"/></choices-outline>
 <choice id="onlytype" title="OnlyType" description="OnlyType" visible="false"><pkg-ref id="local.onlyoffice.retail.layer"/></choice>
 <pkg-ref id="local.onlyoffice.retail.layer" version="${version}" onConclusion="none">${componentPackage}</pkg-ref>
</installer-gui-script>
`;
}

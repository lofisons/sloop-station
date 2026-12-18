// SPDX-License-Identifier: GPL-3.0-only
// electron-builder afterPack hook: on Windows builds, puts SLOOP Station's icon and version details into the .exe
// (what rcedit would do, without needing Wine, so the Windows package can be built on Linux).
const fs = require('node:fs');
const path = require('node:path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const { NtExecutable, NtExecutableResource, Resource, Data } = ResEdit.default || ResEdit;
  const info = context.packager.appInfo;
  const exePath = path.join(context.appOutDir, `${info.productFilename}.exe`);
  const exe = NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = NtExecutableResource.from(exe);

  const ico = Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  const groups = Resource.IconGroupEntry.fromEntries(res.entries);
  const groupId = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, ico.icons.map((i) => i.data));

  const [vi] = Resource.VersionInfo.fromEntries(res.entries);
  const version = info.version.split(/[.-]/).slice(0, 3).map((n) => Number(n) || 0);
  vi.setFileVersion(...version, 0, lang);
  vi.setProductVersion(...version, 0, lang);
  vi.setStringValues({ lang, codepage: 1200 }, {
    FileDescription: 'SLOOP Station', ProductName: 'SLOOP Station', CompanyName: 'lofisons',
    LegalCopyright: 'GPL-3.0-only', OriginalFilename: `${info.productFilename}.exe`, InternalName: 'SLOOP Station',
    FileVersion: info.version, ProductVersion: info.version,
  });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
};

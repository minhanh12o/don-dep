import { packager } from '@electron/packager'; import { execFileSync as x } from 'child_process'; import fs from 'fs';
const [out] = await packager({ dir: '.', name: 'Don Dep', platform: 'darwin', arch: 'arm64', out: 'dist', overwrite: true, asar: false, prune: true, icon: 'build/icon.icns', appBundleId: 'vn.dondep.mac', appCategoryType: 'public.app-category.utilities', ignore: [/^\/(test|build|dist|replica)($|\/)/, /^\/(README\.md|\.gitignore)$/],
  extendInfo: { LSHasLocalizedDisplayName: true, CFBundleDevelopmentRegion: 'vi', CFBundleLocalizations: ['vi', 'en'], NSHumanReadableCopyright: 'clone app by Minhanh12o', NSAppleEventsUsageDescription: 'Dọn Dẹp nhờ Finder dọn Thùng rác và gỡ ứng dụng cần mật khẩu quản trị, và dùng System Events để đọc danh sách mở khi đăng nhập.', NSDownloadsFolderUsageDescription: 'Dọn Dẹp tìm bộ cài cũ, tệp lớn và tệp trùng trong Tải về.', NSDocumentsFolderUsageDescription: 'Dọn Dẹp tìm tệp lớn và tệp trùng trong Tài liệu.', NSDesktopFolderUsageDescription: 'Dọn Dẹp tìm tệp lớn và tệp trùng trên Màn hình nền.', NSRemovableVolumesUsageDescription: 'Dọn Dẹp quét ổ ngoài khi bạn chọn.' } });
const app = out + '/Don Dep.app', res = app + '/Contents/Resources';
// Tên có dấu trong Finder, Dock và Launchpad; tên tệp giữ không dấu cho an toàn
for (const l of ['vi', 'en']) { fs.mkdirSync(`${res}/${l}.lproj`, { recursive: true }); fs.writeFileSync(`${res}/${l}.lproj/InfoPlist.strings`, 'CFBundleDisplayName = "Dọn Dẹp";\nCFBundleName = "Dọn Dẹp";\n'); }
// Bỏ quyền không dùng mà Electron khai sẵn
for (const k of ['NSCameraUsageDescription', 'NSMicrophoneUsageDescription', 'NSAudioCaptureUsageDescription', 'NSBluetoothAlwaysUsageDescription', 'NSBluetoothPeripheralUsageDescription', 'NSAppTransportSecurity'])
  x('python3', ['-c', 'import plistlib,sys;p,k=sys.argv[1:];d=plistlib.load(open(p,"rb"));d.pop(k,None);plistlib.dump(d,open(p,"wb"))', app + '/Contents/Info.plist', k]);
x('rcodesign', ['sign', app], { stdio: 'ignore' }); console.log(app);

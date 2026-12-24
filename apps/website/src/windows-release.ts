export const github = 'https://github.com/merodev-coder/PIXEL';

export function installerUrl(release: {
  tag_name: string;
  assets: { name: string; size: number; state: string }[];
}): string | null {
  if (!/^[\w.-]+$/.test(release.tag_name)) return null;
  const file = release.assets.find(asset => asset.state === 'uploaded' && asset.size > 0
    && /^Backsol-Setup-[\d.]+-x64\.exe$/i.test(asset.name));
  return file ? github + '/releases/download/' + release.tag_name + '/' + file.name : null;
}

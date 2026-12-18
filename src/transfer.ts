import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { FILE_LIMIT } from './library';

export async function exportFile(name: string, raw: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('无法打开分享');
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(raw);
  if (file.size > FILE_LIMIT) {
    file.delete();
    throw new Error('文件过大');
  }
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: '保存 soyo 换机文件' });
}

export async function pickFile(): Promise<string | null> {
  const file = await File.pickFileAsync();
  if (file.canceled) return null;
  if (file.result.size > FILE_LIMIT) throw new Error('文件过大');
  return file.result.text();
}

import { FILE_LIMIT } from './library';

export async function exportFile(name: string, raw: string) {
  const blob = new Blob([raw], { type: 'application/json' });
  if (blob.size > FILE_LIMIT) throw new Error('文件过大');
  const a = document.createElement('a');
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function pickFile(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'application/json,.json';
    picker.oncancel = () => resolve(null);
    picker.onchange = () => {
      const file = picker.files?.[0];
      if (!file) resolve(null);
      else if (file.size > FILE_LIMIT) reject(new Error('文件过大'));
      else file.text().then(resolve, reject);
    };
    picker.click();
  });
}

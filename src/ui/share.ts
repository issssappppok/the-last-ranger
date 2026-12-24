/** Getting a page out of the window, wherever the window is. */
const claude = (): any => (window as any).claude; let dl: any = null, asked = false;
async function downloads() { if (asked) return dl; asked = true; try { dl = await claude()?.use?.('downloads') ?? null; } catch { dl = null; } return dl; }
export async function hasFiles() { return claude() ? !!(await downloads()) : true; }
export async function saveFile(name: string, text: string): Promise<boolean> {
  try { if (claude()) { const d = await downloads(); if (!d) return false; await d.save({ filename: name, data: text }); return true; } const u = URL.createObjectURL(new Blob([text], { type: 'text/plain' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return true; } catch { return false; }
}

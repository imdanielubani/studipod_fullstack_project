/** Opens a signed download link in this tab; the attachment header makes the browser save it. */
export function openDownload(url: string): void {
  window.location.assign(url);
}

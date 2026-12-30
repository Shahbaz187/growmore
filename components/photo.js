/* Shrinks a picked photo in the browser so it uploads quickly (server limit: about 500 KB). */
export async function photoData(file) {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error('Choose a JPEG, PNG or WebP photo.');
  const src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That photo could not be read.')); i.src = src; });
  for (const [max, q] of [[1100, 0.82], [900, 0.75], [700, 0.65]]) {
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const out = c.toDataURL('image/jpeg', q);
    if (out.length < 500000) return out;
  }
  throw new Error('That photo is too large. Try another one.');
}

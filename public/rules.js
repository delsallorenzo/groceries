const plain = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// The order on screen: what is always bought first, then what is bought now and then.
export const inOrder = items => [...items].sort((a, b) => a.rare - b.rare || a.name.localeCompare(b.name));

export const sameName = (a, b) => plain(a) === plain(b);

export const label = x => x.name + (x.qty > 1 ? ` ×${x.qty}` : "");

// What "Copy" puts on the clipboard: what is still to take, in the order on screen, then the notes.
export const asText = (items, notes = "") => [
  ["List", inOrder(items.filter(x => x.qty && !x.taken)).map(label)],
  ["Notes", noteLines(notes)],
].filter(([, lines]) => lines.length).map(([title, lines]) => [title, ...lines.map(l => "- " + l)].join("\n")).join("\n\n");

// "milk, eggs x6" or a pasted list, one product per line -> [{ name, qty }], qty only where it was written.
// A decimal comma (1,5) does not separate. Text made by "Copy" can be pasted back: its titles and notes are left out.
export function entries(text) {
  if (text.includes("\n")) text = text.replace(/^\s*notes:?\s*$[^]*/im, "").replace(/^\s*list:?\s*$/im, "");
  return text.split(/(?<!\d),|,(?!\d)|[;\n]/).map(part => {
    let qty;
    const count = (_, n) => { qty = Math.min(99, Math.max(1, +n)); return " "; };
    const name = part.replace(/^\s*(?:[-–•*]|\[[ x]?\]|\d+[.)]\s)\s*/i, "")
      .replace(/^\s*(\d+)\s*[x×]\s/i, count).replace(/\s[x×]\s?(\d+)(?=\s*(?:\(|$))/i, count);
    return { name: name.replace(/\s+/g, " ").trim().slice(0, 60), qty };
  }).filter(x => x.name);
}
export const asEntry = x => x.name + (x.qty ? ` x${x.qty}` : "");

// Notes are plain text, one "• " per line. bullets() repairs the text after every keystroke or paste;
// deleting the space after a bullet joins the line to the one above, as in any editor.
export const noteLines = text => text.split("\n").map(l => l.replace(/^\s*[•*-]?\s*/, "").trim()).filter(Boolean);
export function bullets(text, deleting) {
  if (deleting) text = text.replace(/\n•(?! )/g, "");
  if (text === "" || (deleting && text === "•")) return "";
  return text.split("\n").map(l => "• " + l.replace(/^\s*[•*-]?\s*/, "").replaceAll("• ", "")).join("\n");
}

import { fromMarkdown } from "mdast-util-from-markdown"
import { gfmFromMarkdown } from "mdast-util-gfm"
import { gfm } from "micromark-extension-gfm"
import type { Nodes } from "mdast"
import { containsLink as rawContainsLink } from "./review"

/**
 * Yeni üyeler için bağlantı denetimi. Ham metin düzenli ifadesi tek başına yetmez: markdown karakter
 * varlıklarını çözer (`[x](https&#58;//kotu.shop)`) ve `mailto:` gibi şemalar da gerçek bağlantı üretir.
 * Bu yüzden gövde GFM olarak ayrıştırılır; link / linkReference / definition düğümü varsa ya da
 * çözülmüş metinde bağlantı kalıbı bulunursa gövde bağlantı içerir sayılır.
 * Yorumlar markdown olarak çizilmez; yine de aynı denetim uygulanır (çözülmüş metin düzenli ifadeyle bakılır).
 */
const LINK_NODES = new Set(["link", "linkReference", "definition", "footnoteDefinition"])

function scan(node: Nodes, texts: string[]): boolean {
  if (LINK_NODES.has(node.type)) return true
  if ("value" in node && typeof node.value === "string") texts.push(node.value)
  if ("children" in node) for (const c of node.children as Nodes[]) if (scan(c, texts)) return true
  return false
}

export function containsLinkStrict(text: string): boolean {
  if (rawContainsLink(text)) return true
  let tree
  try {
    tree = fromMarkdown(text, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] })
  } catch {
    return true // ayrıştırılamıyorsa temkinli ol
  }
  const texts: string[] = []
  if (scan(tree, texts)) return true
  return rawContainsLink(texts.join("\n"))
}

import { schoolFonts, schoolLogo } from "./pdf-assets";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import { db } from "../../../packages/config/db";

export const ink = "#20392E",
  green = "#075341",
  muted = "#52695D",
  pale = "#EDF5EF";
type School = { id: string; name: string; address: string; phone: string };
export async function documentLogo(id: string) {
  const org = await db.organization.findUniqueOrThrow({
    where: { id },
    select: { useOriginalLogo: true },
  });
  if (org.useOriginalLogo) return undefined;
  const custom = await db.privateFile.findFirst({
    where: { kind: "logo", ownerId: id },
    orderBy: { createdAt: "desc" },
    select: { bytes: true },
  });
  return custom ? Buffer.from(custom.bytes) : undefined;
}

// Shared page furniture for the certificate, ID, receipts and registers.
export async function schoolDocument(
  org: School,
  title: string,
  compact = false,
) {
  const doc = new PDFDocument({
    size: compact ? [420, 298] : "A4",
    margin: 0,
    info: { Title: title, Author: org.name },
  });
  doc
    .registerFont("Regular", join(schoolFonts, "school-regular.ttf"))
    .registerFont("Bold", join(schoolFonts, "school-bold.ttf"));
  const logo = await documentLogo(org.id);
  const x = compact ? 20 : 40,
    width = doc.page.width - 2 * x;
  function text(
    value: string,
    left: number,
    top: number,
    w: number,
    size = 10,
    bold = false,
    color = ink,
    options: PDFKit.Mixins.TextOptions = {},
  ) {
    doc
      .font(bold ? "Bold" : "Regular")
      .fontSize(size)
      .fillColor(color)
      .text(value.replaceAll("\u202f", " "), left, top, {
        width: w,
        ...options,
      });
    return doc.y;
  }
  function header() {
    const top = compact ? 12 : 26,
      side = compact ? 42 : 57;
    doc.rect(0, 0, doc.page.width, 5).fill(green);
    try {
      doc.image(logo || schoolLogo, x, top, { fit: [side, side] });
    } catch {
      doc.image(schoolLogo, x, top, { fit: [side, side] });
    }
    const left = x + side + 14;
    let y = text(
      org.name,
      left,
      top,
      width - side - 14,
      compact ? 13 : 18,
      true,
      green,
    );
    y = text(
      org.address + "  ·  " + org.phone,
      left,
      y + 2,
      width - side - 14,
      compact ? 7 : 9,
      false,
      muted,
    );
    y = Math.max(y, top + side) + 8;
    doc
      .rect(x, y, width, 0.8)
      .fill("#CEDCD2")
      .rect(x, y, 40, 3)
      .fill("#EAC247");
    return y + (compact ? 11 : 23);
  }
  function footer(reference: string, page = "") {
    const y = doc.page.height - (compact ? 27 : 38);
    doc.rect(x, y, width, 0.8).fill("#CEDCD2");
    text(reference, x, y + 5, width - 42, compact ? 6 : 8, false, muted);
    if (page)
      text(page, x + width - 40, y + 5, 40, 8, true, green, { align: "right" });
  }
  function signature(y: number, label: string) {
    const w = 170,
      left = x + width - w;
    doc.rect(left, y, w, 0.8).fill("#90A99A");
    text(label, left, y + 5, w, 9, false, muted, { align: "right" });
  }
  return { doc, x, width, text, header, footer, signature };
}

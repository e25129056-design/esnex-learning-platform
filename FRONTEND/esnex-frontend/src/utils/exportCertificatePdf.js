/**
 * Dynamically loads html2canvas and jsPDF only when a user requests a PDF export.
 * Keeps heavy PDF/canvas libraries completely out of initial page bundles.
 */
export async function exportCertificatePdf({
  element,
  filename = "ESNex-Certificate.pdf",
  onClone,
}) {
  if (!element) {
    throw new Error("Certificate element is not available for export.");
  }

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    allowTaint: true,
    ...(typeof onClone === "function" ? { onclone: onClone } : {}),
  });

  const imgData = canvas.toDataURL("image/png");
  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "px",
    format: [canvas.width, canvas.height],
  });

  pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
  pdf.save(filename);
}

import ExcelJS from "exceljs";
import { incidentLat, incidentLng, type Incident } from "./types";

const NAVY = "0B3B8C";
const NAVY_DEEP = "082D6B";
const GOLD = "F59E0B";
const GREEN = "10B981";
const RED = "EF4444";
const ROW_ALT = "F8FAFC";

function statusFill(status: string) {
  switch (status) {
    case "resolved":
      return GREEN;
    case "responding":
      return GOLD;
    default:
      return RED;
  }
}

export async function downloadOpenCasesWorkbook(incidents: Incident[]) {
  const open = incidents.filter(
    (item) => item.status !== "resolved",
  );
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "GORESQ M'LANG";
  workbook.created = new Date();
  workbook.company = "MDRRMO M'lang, North Cotabato";

  const cover = workbook.addWorksheet("Cover", {
    pageSetup: { orientation: "landscape", fitToPage: true },
  });
  cover.columns = [{ width: 28 }, { width: 48 }, { width: 22 }];
  cover.mergeCells("A1:C1");
  cover.getCell("A1").value = "GORESQ M'LANG";
  cover.getCell("A1").font = { bold: true, size: 22, color: { argb: "FFFFFFFF" } };
  cover.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  cover.getCell("A1").alignment = { vertical: "middle", horizontal: "left" };
  cover.getRow(1).height = 36;

  cover.mergeCells("A2:C2");
  cover.getCell("A2").value = "MDRRMO Command Center · Open Incident Report";
  cover.getCell("A2").font = { bold: true, size: 12, color: { argb: "FFFFFFFF" } };
  cover.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY_DEEP } };

  const generated = new Date().toLocaleString();
  const rows = [
    ["Generated", generated],
    ["Coverage", "North Cotabato"],
    ["Open cases", open.length],
    ["Pending / verified", open.filter((i) => i.status === "pending" || i.status === "verified").length],
    ["Responding", open.filter((i) => i.status === "responding").length],
    ["Resolved (excluded)", incidents.filter((i) => i.status === "resolved").length],
  ];
  rows.forEach((item, index) => {
    const row = cover.getRow(4 + index);
    row.getCell(1).value = item[0];
    row.getCell(1).font = { bold: true, color: { argb: NAVY } };
    row.getCell(2).value = item[1];
    row.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "EFF6FF" } };
  });
  cover.getCell("A11").value = "Confidential — for MDRRMO operations use only.";
  cover.getCell("A11").font = { italic: true, color: { argb: "FF64748B" } };

  const sheet = workbook.addWorksheet("Open Cases", {
    views: [{ state: "frozen", ySplit: 1 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });
  sheet.columns = [
    { header: "Case ID", key: "id", width: 14 },
    { header: "Type", key: "type", width: 16 },
    { header: "Status", key: "status", width: 14 },
    { header: "Description", key: "description", width: 48 },
    { header: "Contact", key: "contact", width: 16 },
    { header: "Latitude", key: "lat", width: 14 },
    { header: "Longitude", key: "lng", width: 14 },
    { header: "Reported", key: "reported", width: 22 },
    { header: "Assigned unit", key: "assigned", width: 22 },
  ];

  const header = sheet.getRow(1);
  header.height = 22;
  header.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      bottom: { style: "thin", color: { argb: NAVY_DEEP } },
    };
  });

  open.forEach((incident, index) => {
    const row = sheet.addRow({
      id: incident.id.split("-")[0].toUpperCase(),
      type: incident.incident_type,
      status: incident.status.toUpperCase(),
      description: incident.description,
      contact: incident.contact_number || "—",
      lat: incidentLat(incident) ?? "—",
      lng: incidentLng(incident) ?? "—",
      reported: new Date(incident.created_at).toLocaleString(),
      assigned: incident.assigned_responder_id || "Unassigned",
    });
    row.height = 20;
    if (index % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ROW_ALT } };
      });
    }
    const statusCell = row.getCell("status");
    statusCell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    statusCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: statusFill(incident.status) },
    };
    statusCell.alignment = { horizontal: "center" };
    row.getCell("description").alignment = { wrapText: true, vertical: "top" };
  });

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(open.length + 1, 1), column: 9 },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `GORESQ-Open-Cases-${stamp}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

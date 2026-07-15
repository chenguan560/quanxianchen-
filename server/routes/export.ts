// ============================================================
// 项目导出路由 — JSON / HTML / Markdown / PDF
// ============================================================

import { Router, Request, Response } from 'express';
import { readProject } from '../utils/project-helpers.js';
import PDFDocument from 'pdfkit';

const router = Router();

// GET /api/projects/:id/export?format=json|html|markdown
router.get('/:id/export', (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const format = (req.query.format as string) || 'json';

    // 获取当前版本
    const version = project.versions[project.currentVersionIndex];
    if (!version) {
      res.status(400).json({ success: false, error: 'No version found in project' });
      return;
    }

    switch (format) {
      case 'json': {
        const jsonStr = JSON.stringify(project, null, 2);
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="hardwareforge-${project.id}.json"`);
        res.send(jsonStr);
        return;
      }

      case 'html': {
        const html = generateHtmlExport(project, version);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="hardwareforge-${project.id}.html"`);
        res.send(html);
        return;
      }

      case 'markdown': {
        const md = generateMarkdownExport(project, version);
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="hardwareforge-${project.id}.md"`);
        res.send(md);
        return;
      }

      case 'pdf': {
        const doc = new PDFDocument({ margin: 50, size: 'A4' });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="hardwareforge-${project.id}.pdf"`);
        doc.pipe(res);
        generatePdfExport(doc, project, version);
        doc.end();
        return;
      }

      default: {
        res.status(400).json({ success: false, error: `Unsupported format: ${format}. Use 'json', 'html', 'markdown', or 'pdf'.` });
        return;
      }
    }
  } catch (error: any) {
    console.error('[export] Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;

// ============================================================
// 导出格式生成器
// ============================================================

// ===== PDF 导出（pdfkit） =====
function generatePdfExport(doc: PDFKit.PDFDocument, project: any, version: any): void {
  const { info, bom, wiring, mech, part, instructions, firmware } = version;

  // ---------- helper ----------
  const FONT_SIZE = 10;
  const LINE_GAP = 4;

  function heading(text: string, size: number, y?: number) {
    doc.font('Helvetica-Bold').fontSize(size).text(text, { underline: false });
    doc.moveDown(0.3);
  }

  function body(text: string, opts?: { bold?: boolean; indent?: number }) {
    doc.font(opts?.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(FONT_SIZE);
    doc.text(text, { indent: opts?.indent ?? 0, lineGap: LINE_GAP });
  }

  function kv(label: string, value: string) {
    doc.font('Helvetica-Bold').fontSize(FONT_SIZE).text(`  ${label}: `, { continued: true });
    doc.font('Helvetica').fontSize(FONT_SIZE).text(value, { lineGap: LINE_GAP });
  }

  function hr() {
    doc.moveDown(0.5);
    const y = doc.y;
    doc.strokeColor('#cccccc').lineWidth(0.5).moveTo(50, y).lineTo(545, y).stroke();
    doc.moveDown(0.5);
  }

  // ---------- page 1: title ----------
  doc.font('Helvetica-Bold').fontSize(24).text(project.title || 'Hardware Project', { align: 'center' });
  doc.moveDown(0.5);
  doc.font('Helvetica').fontSize(12).text(`Exported from HardwareForge — ${new Date().toLocaleDateString()}`, { align: 'center' });
  doc.moveDown(0.3);
  hr();
  doc.moveDown(0.5);

  // ---------- summary ----------
  heading('Summary', 16);
  body(info.summary || '(No summary)');
  doc.moveDown(0.3);
  kv('Complexity', info.complexity || 'N/A');
  if (info.features?.length) body(`Features: ${info.features.join(', ')}`, { indent: 20 });
  if (info.components?.length) body(`Components: ${info.components.join(', ')}`, { indent: 20 });
  doc.moveDown(0.5);

  // ---------- BOM ----------
  if (bom?.items?.length) {
    heading('Bill of Materials', 16);
    // table header
    const colX = [50, 200, 380, 460];
    const colW = [150, 180, 80, 85];
    const headers = ['Name', 'Category', 'Qty', 'Price'];
    const rowH = 18;
    let y = doc.y;

    // check page break
    if (y + rowH * (bom.items.length + 2) > 750) {
      doc.addPage();
      y = doc.y;
    }

    doc.font('Helvetica-Bold').fontSize(9);
    doc.rect(50, y, 495, rowH).fill('#f0f0f0').stroke('#cccccc');
    doc.fill('#000000');
    headers.forEach((h, i) => doc.text(h, colX[i] + 4, y + 4, { width: colW[i], align: i >= 2 ? 'right' : 'left' }));
    y += rowH;

    doc.font('Helvetica').fontSize(9);
    for (const item of bom.items) {
      if (y + rowH > 750) {
        doc.addPage();
        y = doc.y;
      }
      const cols = [item.name, item.category, String(item.quantity), `$${item.price.toFixed(2)}`];
      doc.rect(50, y, 495, rowH).stroke('#cccccc');
      cols.forEach((c, i) => doc.text(c, colX[i] + 4, y + 4, { width: colW[i], align: i >= 2 ? 'right' : 'left' }));
      y += rowH;
    }

    // total
    if (y + rowH > 750) { doc.addPage(); y = doc.y; }
    doc.font('Helvetica-Bold').fontSize(9);
    doc.rect(50, y, 495, rowH).fill('#e8e8e8').stroke('#cccccc');
    doc.fill('#000000');
    doc.text('Total', colX[0] + 4, y + 4);
    doc.text(`$${bom.totalCost.toFixed(2)}`, colX[3] + 4, y + 4, { width: colW[3], align: 'right' });
    y += rowH;
    doc.y = y;
    doc.moveDown(0.5);
  }

  // ---------- Wiring ----------
  if (wiring?.components?.length) {
    doc.addPage();
    heading('Wiring Diagram', 16);
    for (const comp of wiring.components) {
      kv(comp.name, comp.type);
      if (comp.pins?.length) {
        body(`  Pins: ${comp.pins.map((p: any) => p.label).join(', ')}`, { indent: 20 });
      }
    }
    if (wiring.connections?.length) {
      doc.moveDown(0.3);
      heading('Connections', 12);
      for (const conn of wiring.connections) {
        body(`  ${conn.from} → ${conn.to}  (${conn.type})`);
      }
    }
  }

  // ---------- Mechanical ----------
  if (mech?.components?.length) {
    doc.addPage();
    heading('Mechanical / Enclosure', 16);
    if (mech.enclosure) {
      kv('Enclosure', `${mech.enclosure.width} × ${mech.enclosure.height} × ${mech.enclosure.depth} mm`);
    }
    doc.moveDown(0.3);
    for (const comp of mech.components) {
      kv(comp.name, `${comp.width}×${comp.height}×${comp.depth} mm @ (${comp.position.x}, ${comp.position.y}, ${comp.position.z})`);
    }
  }

  // ---------- Instructions ----------
  if (instructions?.steps?.length) {
    doc.addPage();
    heading('Assembly Instructions', 16);
    kv('Estimated Time', instructions.estimatedTime || 'N/A');
    if (instructions.tools?.length) {
      body(`Tools Required: ${instructions.tools.join(', ')}`, { indent: 20 });
    }
    doc.moveDown(0.5);
    for (const step of instructions.steps) {
      if (doc.y > 700) doc.addPage();
      heading(`Step ${step.stepNumber}: ${step.title}`, 13);
      body(step.description || '(No description)');
      if (step.duration) body(`⏱ ${step.duration}`, { indent: 20 });
      if (step.warnings?.length) {
        body(`⚠ Warnings: ${step.warnings.join('; ')}`, { indent: 20 });
      }
      doc.moveDown(0.3);
    }
  }

  // ---------- Firmware ----------
  if (firmware) {
    doc.addPage();
    heading('Firmware / Code', 16);
    kv('Platform', firmware.platform || 'N/A');
    kv('Language', firmware.language || 'N/A');
    if (firmware.libraries?.length) body(`Libraries: ${firmware.libraries.join(', ')}`, { indent: 20 });
    doc.moveDown(0.5);
    for (const file of firmware.files || []) {
      if (doc.y > 680) doc.addPage();
      heading(file.filename, 12);
      body(file.description || '', { indent: 20 });
      doc.moveDown(0.3);
      // code block (monospace)
      doc.font('Courier').fontSize(8);
      const lines = (file.content || '').split('\n');
      for (const line of lines) {
        if (doc.y > 750) { doc.addPage(); doc.font('Courier').fontSize(8); }
        doc.text(line, { indent: 20, lineGap: 2 });
      }
      doc.font('Helvetica').fontSize(FONT_SIZE);
      doc.moveDown(0.3);
    }
  }

  // ---------- footer ----------
  doc.moveDown(1);
  hr();
  doc.font('Helvetica').fontSize(8).fillColor('#999999')
    .text(`Exported from HardwareForge — ${new Date().toISOString()}`, { align: 'center' });
  doc.fillColor('#000000');
}

function generateHtmlExport(project: any, version: any): string {
  const { info, bom, wiring, mech, part, instructions, firmware } = version;

  const bomRows = bom.items.map((item: any) => `
    <tr>
      <td>${escapeHtml(item.name)}</td>
      <td>${item.quantity}</td>
      <td>${escapeHtml(item.category)}</td>
      <td>$${item.price.toFixed(2)}</td>
    </tr>`).join('');

  const steps = instructions.steps.map((s: any) => `
    <div class="step">
      <h3>Step ${s.stepNumber}: ${escapeHtml(s.title)}</h3>
      <p>${escapeHtml(s.description)}</p>
      ${s.duration ? `<p class="meta">⏱ ${escapeHtml(s.duration)}</p>` : ''}
      ${s.warnings?.length ? `<div class="warnings"><strong>⚠ Warnings:</strong><ul>${s.warnings.map((w: string) => `<li>${escapeHtml(w)}</li>`).join('')}</ul></div>` : ''}
    </div>`).join('');

  const firmwareSection = firmware
    ? `<h2>Firmware / Code</h2>
       <p><strong>Platform:</strong> ${escapeHtml(firmware.platform)}</p>
       <p><strong>Language:</strong> ${escapeHtml(firmware.language)}</p>
       ${firmware.files.map((f: any) => `
         <h3>${escapeHtml(f.filename)}</h3>
         <p>${escapeHtml(f.description)}</p>
         <pre><code>${escapeHtml(f.content)}</code></pre>
       `).join('')}`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(project.title)} — HardwareForge Export</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 900px; margin: 0 auto; padding: 2rem; }
    h1 { font-size: 2rem; margin-bottom: 0.5rem; }
    h2 { font-size: 1.5rem; margin-top: 2rem; border-bottom: 2px solid #eee; padding-bottom: 0.3rem; }
    h3 { font-size: 1.1rem; margin-top: 1rem; }
    .meta { color: #666; font-size: 0.9rem; }
    table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
    th, td { border: 1px solid #ddd; padding: 0.5rem; text-align: left; }
    th { background: #f5f5f5; }
    .step { background: #f9f9f9; padding: 1rem; margin: 0.5rem 0; border-left: 4px solid #0070f3; border-radius: 0 4px 4px 0; }
    .warnings { background: #fff3cd; padding: 0.5rem; border-radius: 4px; margin-top: 0.5rem; }
    pre { background: #1e1e1e; color: #d4d4d4; padding: 1rem; border-radius: 4px; overflow-x: auto; }
    code { font-family: 'Fira Code', 'Consolas', monospace; }
    .meta { color: #666; font-size: 0.9rem; }
  </style>
</head>
<body>
  <h1>${escapeHtml(project.title)}</h1>
  <p class="meta">Created: ${project.createdAt} | Version: ${version.versionLabel}</p>
  <p class="meta">Prompt: ${escapeHtml(project.prompt)}</p>

  <h2>Summary</h2>
  <p>${escapeHtml(info.summary)}</p>
  <p><strong>Complexity:</strong> ${info.complexity}</p>
  ${info.features.length ? `<p><strong>Features:</strong> ${info.features.map(escapeHtml).join(', ')}</p>` : ''}
  ${info.components.length ? `<p><strong>Components:</strong> ${info.components.map(escapeHtml).join(', ')}</p>` : ''}

  <h2>Bill of Materials</h2>
  <table>
    <thead><tr><th>Name</th><th>Qty</th><th>Category</th><th>Price</th></tr></thead>
    <tbody>${bomRows}</tbody>
  </table>
  <p><strong>Total Cost:</strong> $${bom.totalCost.toFixed(2)}</p>

  ${part?.alternativeComponents?.length ? `
  <h2>Alternative Parts</h2>
  ${part.alternativeComponents.map((group: any) => {
    const origName = bom.items.find((i: any) => i.id === group.forComponent)?.name || group.forComponent;
    return `
    <div class="alt-group">
      <h3>For: ${escapeHtml(origName)}</h3>
      <ul>
        ${group.alternatives.map((alt: any) => `
          <li><strong>${escapeHtml(alt.name)}</strong> — $${alt.price.toFixed(2)}${alt.notes ? ` — ${escapeHtml(alt.notes)}` : ''}</li>
        `).join('')}
      </ul>
    </div>`;
  }).join('')}
  ` : ''}

  <h2>Instructions</h2>
  <p><strong>Estimated Time:</strong> ${escapeHtml(instructions.estimatedTime)}</p>
  ${instructions.tools.length ? `<p><strong>Tools Required:</strong> ${instructions.tools.map(escapeHtml).join(', ')}</p>` : ''}
  ${steps}

  ${firmwareSection}

  <hr>
  <p class="meta">Exported from HardwareForge — ${new Date().toISOString()}</p>
</body>
</html>`;
}

/** Markdown 转义表 */
function escapeMd(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\*/g, '\\*')
    .replace(/#/g, '\\#')
    .replace(/`/g, '\\`')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/_/g, '\\_')
    .replace(/>/g, '\\>')
    .replace(/-/g, '\\-');
}

function generateMarkdownExport(project: any, version: any): string {
  const { info, bom, wiring, mech, part, instructions, firmware } = version;

  let md = `# ${escapeMd(project.title)}\n\n`;
  md += `**Created:** ${project.createdAt}  \n`;
  md += `**Version:** ${escapeMd(version.versionLabel)}  \n`;
  md += `**Prompt:** ${escapeMd(project.prompt)}\n\n`;

  md += `## Summary\n\n`;
  md += `${escapeMd(info.summary)}\n\n`;
  md += `- **Complexity:** ${escapeMd(info.complexity)}\n`;
  if (info.features.length) md += `- **Features:** ${info.features.map(escapeMd).join(', ')}\n`;
  if (info.components.length) md += `- **Components:** ${info.components.map(escapeMd).join(', ')}\n`;
  md += '\n';

  md += `## Bill of Materials\n\n`;
  md += `| Name | Qty | Category | Price |\n`;
  md += `|------|-----|----------|-------|\n`;
  for (const item of bom.items) {
    md += `| ${escapeMd(item.name)} | ${item.quantity} | ${escapeMd(item.category)} | $${item.price.toFixed(2)} |\n`;
  }
  md += `| **Total** | | | **$${bom.totalCost.toFixed(2)}** |\n\n`;

  // --- Part: Alternative Components ---
  if (part?.alternativeComponents?.length) {
    md += `## Alternative Parts\n\n`;
    for (const group of part.alternativeComponents) {
      const origName = bom.items.find((i: any) => i.id === group.forComponent)?.name || group.forComponent;
      md += `### For: ${escapeMd(origName)}\n\n`;
      for (const alt of group.alternatives) {
        md += `- **${escapeMd(alt.name)}** — $${alt.price.toFixed(2)}`;
        if (alt.notes) md += ` — ${escapeMd(alt.notes)}`;
        md += '\n';
      }
      md += '\n';
    }
  }

  // --- Wiring ---
  if (wiring?.components?.length) {
    md += `## Wiring Diagram\n\n`;
    md += `| Component | Type | Pins |\n`;
    md += `|-----------|------|------|\n`;
    for (const comp of wiring.components) {
      const pinLabels = comp.pins.map((p: any) => p.label).join(', ');
      md += `| ${escapeMd(comp.name)} | ${escapeMd(comp.type)} | ${escapeMd(pinLabels)} |\n`;
    }
    md += '\n';
    if (wiring.connections?.length) {
      md += `**Connections:**\n\n`;
      for (const conn of wiring.connections) {
        md += `- ${escapeMd(conn.from)} → ${escapeMd(conn.to)} (${conn.type})\n`;
      }
      md += '\n';
    }
  }

  // --- Mech ---
  if (mech?.components?.length) {
    md += `## Mechanical / Enclosure\n\n`;
    if (mech.enclosure) {
      md += `**Enclosure:** ${mech.enclosure.width}×${mech.enclosure.height}×${mech.enclosure.depth} mm\n\n`;
    }
    md += `| Component | Dimensions (mm) | Position (x, y, z) |\n`;
    md += `|-----------|-----------------|--------------------|\n`;
    for (const comp of mech.components) {
      const dims = `${comp.width}×${comp.height}×${comp.depth}`;
      const pos = `(${comp.position.x}, ${comp.position.y}, ${comp.position.z})`;
      md += `| ${escapeMd(comp.name)} | ${dims} | ${pos} |\n`;
    }
    md += '\n';
  }

  md += `## Instructions\n\n`;
  md += `**Estimated Time:** ${escapeMd(instructions.estimatedTime)}\n\n`;
  if (instructions.tools.length) md += `**Tools Required:** ${instructions.tools.map(escapeMd).join(', ')}\n\n`;
  for (const step of instructions.steps) {
    md += `### Step ${step.stepNumber}: ${escapeMd(step.title)}\n\n`;
    md += `${escapeMd(step.description)}\n\n`;
    if (step.duration) md += `> ⏱ ${escapeMd(step.duration)}\n\n`;
    if (step.warnings?.length) md += `> ⚠ **Warnings:** ${step.warnings.map(escapeMd).join('; ')}\n\n`;
  }

  if (firmware) {
    md += `## Firmware / Code\n\n`;
    md += `- **Platform:** ${escapeMd(firmware.platform)}\n`;
    md += `- **Language:** ${escapeMd(firmware.language)}\n`;
    if (firmware.libraries?.length) md += `- **Libraries:** ${firmware.libraries.map(escapeMd).join(', ')}\n`;
    md += '\n';
    for (const file of firmware.files) {
      md += `### ${escapeMd(file.filename)}\n\n`;
      md += `${escapeMd(file.description)}\n\n`;
      md += '```' + file.language + '\n';
      md += (file.content || '').replace(/```/g, '\\`\\`\\`') + '\n';
      md += '```\n\n';
    }
  }

  md += `---\n*Exported from HardwareForge — ${new Date().toISOString()}*\n`;
  return md;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

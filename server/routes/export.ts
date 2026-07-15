// ============================================================
// 项目导出路由 — JSON / HTML / Markdown
// ============================================================

import { Router, Request, Response } from 'express';
import { readProject } from '../utils/project-helpers.js';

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

      default: {
        res.status(400).json({ success: false, error: `Unsupported format: ${format}. Use 'json', 'html', or 'markdown'.` });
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

function generateHtmlExport(project: any, version: any): string {
  const { info, bom, wiring, mech, instructions, firmware } = version;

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

function generateMarkdownExport(project: any, version: any): string {
  const { info, bom, instructions, firmware } = version;

  let md = `# ${project.title}\n\n`;
  md += `**Created:** ${project.createdAt}  \n`;
  md += `**Version:** ${version.versionLabel}  \n`;
  md += `**Prompt:** ${project.prompt}\n\n`;

  md += `## Summary\n\n`;
  md += `${info.summary}\n\n`;
  md += `- **Complexity:** ${info.complexity}\n`;
  if (info.features.length) md += `- **Features:** ${info.features.join(', ')}\n`;
  if (info.components.length) md += `- **Components:** ${info.components.join(', ')}\n`;
  md += '\n';

  md += `## Bill of Materials\n\n`;
  md += `| Name | Qty | Category | Price |\n`;
  md += `|------|-----|----------|-------|\n`;
  for (const item of bom.items) {
    md += `| ${item.name} | ${item.quantity} | ${item.category} | $${item.price.toFixed(2)} |\n`;
  }
  md += `| **Total** | | | **$${bom.totalCost.toFixed(2)}** |\n\n`;

  md += `## Instructions\n\n`;
  md += `**Estimated Time:** ${instructions.estimatedTime}\n\n`;
  if (instructions.tools.length) md += `**Tools Required:** ${instructions.tools.join(', ')}\n\n`;
  for (const step of instructions.steps) {
    md += `### Step ${step.stepNumber}: ${step.title}\n\n`;
    md += `${step.description}\n\n`;
    if (step.duration) md += `> ⏱ ${step.duration}\n\n`;
    if (step.warnings?.length) md += `> ⚠ **Warnings:** ${step.warnings.join('; ')}\n\n`;
  }

  if (firmware) {
    md += `## Firmware / Code\n\n`;
    md += `- **Platform:** ${firmware.platform}\n`;
    md += `- **Language:** ${firmware.language}\n`;
    if (firmware.libraries?.length) md += `- **Libraries:** ${firmware.libraries.join(', ')}\n`;
    md += '\n';
    for (const file of firmware.files) {
      md += `### ${file.filename}\n\n`;
      md += `${file.description}\n\n`;
      md += '```' + file.language + '\n';
      md += file.content + '\n';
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

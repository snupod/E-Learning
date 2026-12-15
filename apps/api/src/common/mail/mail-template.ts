function escape(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );
}

export function renderMail(subject: string, body: string): string {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(subject)}</title></head>
<body style="margin:0;background:#f4f6fa;color:#172033;font-family:Arial,sans-serif;line-height:1.6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fff;border-radius:12px">
<tr><td style="padding:24px 24px 0;font-weight:bold;color:#2443c8">Arjuna Insight</td></tr>
<tr><td style="padding:16px 24px 24px;word-break:break-word"><h1 style="font-size:22px;line-height:1.35;margin:0 0 20px">${escape(subject)}</h1>${body}</td></tr>
<tr><td style="padding:20px 24px;background:#eef1f7;font-size:12px;color:#46516a">Email otomatis Arjuna Insight. Jangan bagikan kode verifikasi atau tautan akun Anda.</td></tr>
</table></td></tr></table></body></html>`;
}

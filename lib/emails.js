// Email templates + ZeptoMail sender.
// Table layout and inline styles only: that's what Gmail, Outlook and phone mail apps render reliably.
// Same look as the website: warm off-white background, near-black text, one clay accent, serif headings.

const C = { paper: '#faf9f5', card: '#ffffff', ink: '#141413', ink2: '#3d3d3a', ink3: '#6b6a64', rule: '#e3e0d4', accent: '#b4532f' };
const SERIF = "'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif";
const SANS = "-apple-system,'Segoe UI',Roboto,Arial,sans-serif";
const MONO = "Consolas,'Courier New',monospace";

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function shell({ preheader, label, heading, bodyHtml, footer }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
    <tr><td style="padding:0 0 16px;font-family:${SERIF};font-size:20px;font-weight:600;color:${C.ink};">Sunil Bishnoi<span style="color:${C.accent};">.</span></td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.ink};padding:32px 28px;">
      <div style="font-family:${MONO};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.accent};margin:0 0 12px;">${esc(label)}</div>
      <h1 style="margin:0 0 16px;font-family:${SERIF};font-size:28px;line-height:1.15;font-weight:600;color:${C.ink};">${esc(heading)}</h1>
      ${bodyHtml}
    </td></tr>
    <tr><td style="padding:18px 4px 0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.ink3};">${footer}</td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function detailsTable(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.ink};margin:8px 0 24px;">
${rows.map(([k, v]) => `<tr>
  <td valign="top" style="padding:10px 12px 10px 0;border-bottom:1px solid ${C.rule};font-family:${MONO};font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${C.ink3};width:110px;">${esc(k)}</td>
  <td valign="top" style="padding:10px 0;border-bottom:1px solid ${C.rule};font-family:${SANS};font-size:15px;line-height:1.5;color:${C.ink};">${esc(v).replace(/\n/g, '<br>')}</td>
</tr>`).join('')}
</table>`;
}

const button = (href, text) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 8px 8px 0;display:inline-table;"><tr><td style="background:${C.accent};border-radius:8px;"><a href="${esc(href)}" style="display:inline-block;padding:12px 20px;font-family:${SANS};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${esc(text)}</a></td></tr></table>`;

const PLAN = { build: 'One-time build', managed: 'Fully managed', 'not-sure': 'Not sure yet' };
const NEED = { new: 'A new website', redo: 'Redo current website', shop: 'Orders, bookings or payments', care: 'Website care', unsure: 'Not sure yet' };

function waNumber(phone) {
  const d = String(phone).replace(/\D/g, '').replace(/^0+/, '');
  return d.length === 10 ? '91' + d : d;
}

// ---- 1. Alert to the site owner ----
export function ownerAlert(lead) {
  const rows = [
    ['Name', lead.name], ['Phone', lead.phone], ['Email', lead.email], ['Business', lead.business],
    ['City', lead.city], ['Needs', NEED[lead.need]], ['Option', PLAN[lead.plan]], ['Message', lead.message],
    ['Page', lead.page], ['Reference', lead.ref],
  ].filter(([, v]) => v);
  const firstName = lead.name.split(/\s+/)[0];
  const wa = `https://wa.me/${waNumber(lead.phone)}?text=${encodeURIComponent(`Hi ${firstName}, this is Sunil — thanks for your website enquiry.`)}`;
  const body = `
<p style="margin:0 0 8px;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.ink2};">Received ${esc(lead.receivedAt)}. They were told you’d reply within 24 hours.</p>
${detailsTable(rows)}
${button(wa, 'Reply on WhatsApp')}${button(`tel:+${waNumber(lead.phone)}`, 'Call')}${lead.email ? button(`mailto:${lead.email}`, 'Email') : ''}`;
  return {
    subject: `New enquiry: ${lead.name} — ${NEED[lead.need]}${lead.city ? `, ${lead.city}` : ''}`,
    html: shell({ preheader: `${lead.name} · ${lead.phone} · ${NEED[lead.need]}`, label: `New enquiry · ${lead.ref}`, heading: `${lead.name} wants a website`, bodyHtml: body, footer: 'Sent by the enquiry form on sunilbishnoi.co.in.' }),
    text: `New enquiry ${lead.ref}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nWhatsApp: ${wa}`,
  };
}

// ---- 2. Confirmation to the person who enquired ----
export function customerAck(lead, site) {
  const firstName = lead.name.split(/\s+/)[0];
  // Only fixed / validated values here. Free text (business, message) is never echoed to an
  // address we haven't verified, so the form can't be used to send spam to third parties.
  const rows = [['Reference', lead.ref], ['Needs', NEED[lead.need]], ['Option', PLAN[lead.plan]]];
  const body = `
<p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:1.65;color:${C.ink2};">Hi ${esc(firstName)}, thanks for getting in touch. I’ve received your request and will contact you on <b style="color:${C.ink};">${esc(lead.phone)}</b> within 24 hours (Monday to Saturday).</p>
<p style="margin:0 0 8px;font-family:${SANS};font-size:16px;line-height:1.65;color:${C.ink2};">Here’s what you sent:</p>
${detailsTable(rows)}
<p style="margin:0 0 6px;font-family:${SERIF};font-size:18px;font-weight:600;color:${C.ink};">What happens next</p>
<ol style="margin:0 0 20px;padding-left:20px;font-family:${SANS};font-size:15px;line-height:1.7;color:${C.ink2};">
  <li>A short call to understand your business.</li>
  <li>A fixed quote, the same day.</li>
  <li>A preview link of your site within 2–3 days of starting.</li>
</ol>
<p style="margin:0;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.ink2};">If anything is urgent, just reply to this email.</p>
<p style="margin:20px 0 0;font-family:${SERIF};font-size:17px;color:${C.ink};">— Sunil</p>`;
  return {
    subject: `Got your request, ${firstName} (${lead.ref})`,
    html: shell({ preheader: `I’ll contact you on ${lead.phone} within 24 hours.`, label: 'Request received', heading: 'Thanks — I’ll be in touch soon.', bodyHtml: body, footer: `You’re getting this because you sent an enquiry at ${esc(site)}. This is a one-off email, not a mailing list.` }),
    text: `Hi ${firstName},\n\nThanks for getting in touch. I'll contact you on ${lead.phone} within 24 hours (Mon–Sat).\n\nReference: ${lead.ref}\n\nWhat happens next:\n1. A short call to understand your business.\n2. A fixed quote, the same day.\n3. A preview link within 2–3 days of starting.\n\nIf anything is urgent, just reply to this email.\n\n— Sunil\n${site}`,
  };
}

// ---- ZeptoMail sender ----
// Docs: https://www.zoho.com/zeptomail/help/api/email-sending.html
export async function sendZepto(env, { to, toName, subject, html, text, replyTo }) {
  const host = env.ZEPTO_HOST || 'api.zeptomail.in';
  const token = env.ZEPTOMAIL_TOKEN.replace(/^Zoho-enczapikey\s+/i, '');
  const res = await fetch(`https://${host}/v1.1/email`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Zoho-enczapikey ${token}` },
    body: JSON.stringify({
      from: { address: env.MAIL_FROM, name: env.MAIL_FROM_NAME || 'Sunil Bishnoi' },
      to: [{ email_address: { address: to, name: toName || '' } }],
      ...(replyTo ? { reply_to: [{ address: replyTo.address, name: replyTo.name || '' }] } : {}),
      subject,
      htmlbody: html,
      textbody: text,
      track_clicks: false,
      track_opens: false,
    }),
  });
  if (!res.ok) throw new Error(`ZeptoMail ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

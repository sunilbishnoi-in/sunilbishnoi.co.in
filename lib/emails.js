// Email templates + ZeptoMail sender.
// Table layout and inline styles only: that's what Gmail, Outlook and phone mail apps render reliably.
// Same look as the website: warm paper background, white card, near-black text, one clay accent, serif headings.

import { pageName } from './pages.js';

const C = {
  page: '#eeebe2', card: '#ffffff', soft: '#f8f6f0', ink: '#1f1e1b', ink2: '#3d3d3a', ink3: '#6b6a64',
  rule: '#e6e1d4', clay: '#c6613f', clayDeep: '#b4532f', claySoft: '#f7e8e0', cream: '#faf8f3', ok: '#3f6b4a',
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const p = (html, extra = '') => `<p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:1.65;color:${C.ink2};${extra}">${html}</p>`;

// Layout: dark ink masthead → white body → quiet footer. 600px max, stacks naturally on phones.
function shell({ preheader, label, heading, bodyHtml, footer }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};">
<tr><td align="center" style="padding:24px 10px 36px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border-radius:16px;overflow:hidden;background:${C.card};border:1px solid ${C.rule};">
    <tr><td style="background:${C.ink};padding:22px 28px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="font-family:${SERIF};font-size:21px;color:${C.cream};letter-spacing:-.2px;">Sunil Bishnoi</td>
        <td align="right" style="font-family:${SANS};font-size:12px;color:#b9b4a6;">Websites for businesses</td>
      </tr></table>
    </td></tr>
    <tr><td style="height:4px;line-height:4px;font-size:0;background:${C.clay};">&nbsp;</td></tr>
    <tr><td style="padding:32px 28px 8px;">
      <p style="margin:0 0 10px;font-family:${SANS};font-size:13px;font-weight:bold;color:${C.clayDeep};">${esc(label)}</p>
      <h1 style="margin:0 0 18px;font-family:${SERIF};font-size:28px;line-height:1.25;font-weight:normal;color:${C.ink};">${esc(heading)}</h1>
      ${bodyHtml}
    </td></tr>
    <tr><td style="padding:18px 28px 24px;border-top:1px solid ${C.rule};background:${C.soft};font-family:${SANS};font-size:12px;line-height:1.7;color:${C.ink3};">${footer}<br><span style="color:${C.ink2};">Sunil Bishnoi</span> · Independent web developer · Rajasthan, India</td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function detailsTable(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${C.rule};border-radius:12px;margin:4px 0 24px;border-collapse:separate;">
${rows.map(([k, v], i) => `<tr>
  <td valign="top" style="padding:12px 14px;${i ? `border-top:1px solid ${C.rule};` : ''}font-family:${SANS};font-size:13px;color:${C.ink3};width:105px;">${esc(k)}</td>
  <td valign="top" style="padding:12px 14px 12px 0;${i ? `border-top:1px solid ${C.rule};` : ''}font-family:${SANS};font-size:15px;line-height:1.5;color:${C.ink};font-weight:600;word-break:break-word;">${esc(v).replace(/\n/g, '<br>')}</td>
</tr>`).join('')}
</table>`;
}

// A reference number shown like a ticket stub.
const ticket = (ref, note) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 24px;border:1px dashed ${C.clay};border-radius:12px;background:${C.claySoft};">
<tr><td style="padding:14px 16px;font-family:${SANS};font-size:13px;color:${C.clayDeep};">Your reference<br><span style="font-family:${SERIF};font-size:24px;color:${C.ink};letter-spacing:.5px;">${esc(ref)}</span></td>
<td align="right" style="padding:14px 16px;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.ink2};">${note}</td></tr></table>`;

// Where the request is now: step 1 done, the rest still to come.
const tracker = (items) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px;"><tr>
${items.map(([t, done], i) => `<td valign="top" width="${Math.floor(100 / items.length)}%" style="padding:0 2px;">
  <div style="height:6px;border-radius:3px;background:${done ? C.clay : C.rule};font-size:0;line-height:0;">&nbsp;</div>
  <p style="margin:8px 0 0;font-family:${SANS};font-size:12px;line-height:1.35;color:${done ? C.ink : C.ink3};${done ? 'font-weight:bold;' : ''}">${done ? '✓ ' : `${i + 1}. `}${esc(t)}</p>
</td>`).join('')}
</tr></table>`;

const button = (href, text, ghost = false) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;margin:0 8px 10px 0;"><tr><td style="background:${ghost ? C.card : C.ink};border:1px solid ${ghost ? C.rule : C.ink};border-radius:10px;"><a href="${esc(href)}" style="display:inline-block;padding:13px 22px;font-family:${SANS};font-size:15px;font-weight:bold;color:${ghost ? C.ink : '#ffffff'};text-decoration:none;border-radius:10px;">${esc(text)}</a></td></tr></table>`;

const steps = (items) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
${items.map(([t, d], i) => `<tr>
  <td valign="top" width="38" style="padding:0 0 16px;"><div style="width:28px;height:28px;line-height:28px;border-radius:14px;background:${C.ink};color:${C.cream};text-align:center;font-family:${SERIF};font-size:14px;">${i + 1}</div></td>
  <td valign="top" style="padding:3px 0 16px;font-family:${SANS};font-size:15px;line-height:1.55;color:${C.ink2};"><b style="color:${C.ink};">${esc(t)}</b><br>${esc(d)}</td>
</tr>`).join('')}
</table>`;

// Signature with an initials badge (no images, so nothing is blocked by mail apps).
const signature = (site) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 10px;"><tr>
<td valign="middle" style="width:46px;height:46px;border-radius:23px;background:${C.clay};text-align:center;font-family:${SERIF};font-size:18px;color:#ffffff;">SB</td>
<td valign="middle" style="padding-left:12px;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.ink3};"><span style="font-family:${SERIF};font-size:18px;color:${C.ink};">Sunil Bishnoi</span><br>Web developer · <a href="https://${esc(site)}" style="color:${C.clayDeep};text-decoration:none;">${esc(site)}</a></td>
</tr></table>`;

const PLAN = { build: 'One-time build', managed: 'Fully managed', 'not-sure': 'Not sure yet' };
const NEED = { new: 'A new website', redo: 'Redo current website', shop: 'Orders, bookings or payments', care: 'Website care', system: 'Business software / automation', unsure: 'Not sure yet' };

function waNumber(phone) {
  const d = String(phone).replace(/\D/g, '').replace(/^0+/, '');
  return d.length === 10 ? '91' + d : d;
}

// ---- 1. Alert to the site owner ----
export function ownerAlert(lead) {
  const rows = [
    ['Name', lead.name], ['Phone', lead.phone], ['Email', lead.email], ['Business', lead.business],
    ['City', lead.city], ['Needs', NEED[lead.need]], ['Option', PLAN[lead.plan]], ['Message', lead.message],
    ['Came from', lead.page ? pageName(lead.page) : ''], ['Reference', lead.ref],
  ].filter(([, v]) => v);
  const firstName = lead.name.split(/\s+/)[0];
  const wa = `https://wa.me/${waNumber(lead.phone)}?text=${encodeURIComponent(`Hi ${firstName}, this is Sunil — thanks for your website enquiry.`)}`;
  const body = `
${p(`Received ${esc(lead.receivedAt)}. They were told you’d reply within <b style="color:${C.ink};">one business day</b>.`)}
${detailsTable(rows)}
${button(wa, 'Reply on WhatsApp')}${button(`tel:+${waNumber(lead.phone)}`, 'Call', true)}${lead.email ? button(`mailto:${lead.email}`, 'Email', true) : ''}`;
  return {
    subject: `New enquiry: ${lead.name} — ${NEED[lead.need]}${lead.city ? `, ${lead.city}` : ''}`,
    html: shell({ preheader: `${lead.name} · ${lead.phone} · ${NEED[lead.need]}`, label: `New enquiry · ${lead.ref}`, heading: `${lead.name} wants a website`, bodyHtml: body, footer: 'Sent by the enquiry form on sunilbishnoi.co.in. Open the admin panel to add notes or change the status.' }),
    text: `New enquiry ${lead.ref}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nWhatsApp: ${wa}`,
  };
}

// ---- 2. Confirmation to the person who enquired ----
export function customerAck(lead, site) {
  const firstName = lead.name.split(/\s+/)[0];
  // Only fixed / validated values here. Free text (business, message) is never echoed to an
  // address we haven't verified, so the form can't be used to send spam to third parties.
  const rows = [['Reference', lead.ref], ['You need', NEED[lead.need]], ['Option', PLAN[lead.plan]]];
  const body = `
${p(`Hi ${esc(firstName)}, thank you for getting in touch. Your request is with me, and I’ll call or WhatsApp you on <b style="color:${C.ink};">${esc(lead.phone)}</b> within one business day (Monday to Saturday).`)}
${tracker([['Request received', true], ['Short call', false], ['Fixed quote', false], ['Preview link', false]])}
${ticket(lead.ref, 'Mention this if you<br>message me.')}
${detailsTable(rows.slice(1))}
<p style="margin:0 0 14px;font-family:${SERIF};font-size:20px;color:${C.ink};">What happens next</p>
${steps([
    ['A short call', '10–15 minutes about your business and what you need. No jargon.'],
    ['A fixed, written quote', 'Everything included is written down, with no hidden costs.'],
    ['A design preview on your phone', 'Check it on your phone and tell me what to change. You pay the balance only when you’re happy.'],
  ])}
${p('Questions in the meantime? Just reply to this email — it comes straight to me.', 'margin-bottom:18px;')}
${signature(site)}`;
  return {
    subject: `Got your request, ${firstName} (${lead.ref})`,
    html: shell({ preheader: `I’ll contact you on ${lead.phone} within one business day.`, label: 'Request received', heading: `Thanks, ${firstName} — I’ll be in touch soon.`, bodyHtml: body, footer: `You’re getting this one-off email because you sent an enquiry at ${esc(site)}. It’s not a mailing list.` }),
    text: `Hi ${firstName},\n\nThank you for getting in touch. I'll contact you on ${lead.phone} within one business day (Mon–Sat).\n\nReference: ${lead.ref}\nYou need: ${NEED[lead.need]}\nOption: ${PLAN[lead.plan]}\n\nWhat happens next:\n1. A short call to understand your business.\n2. A fixed, written quote.\n3. A design preview you can check on your phone.\n\nQuestions? Just reply to this email.\n\nSunil Bishnoi\n${site}`,
  };
}

// ---- 3. Admin password reset ----
// Password-reset code. The code is digits only, so nothing user-supplied reaches the HTML.
export function passwordResetCode({ code, minutes, country }) {
  const safe = String(code).replace(/\D/g, '').slice(0, 7);
  const body = `
${p('Someone (hopefully you) asked to reset the password for the admin panel. Enter this code on the reset screen:')}
<p style="margin:18px 0;font:700 34px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:8px;color:${C.ink};">${safe}</p>
${p(`The code works once and expires in <b style="color:${C.ink};">${minutes} minutes</b>. After the reset, every device that was logged in is signed out.`, 'margin-top:10px;')}
${p(`Never share this code with anyone. If you didn’t ask for it, ignore this email — your password stays the same.${country ? ` The request came from: ${esc(country)}.` : ''}`, `font-size:14px;color:${C.ink3};`)}`;
  return {
    subject: `${safe} is your admin reset code`,
    html: shell({ preheader: `Code expires in ${minutes} minutes.`, label: 'Admin panel', heading: 'Your password reset code', bodyHtml: body, footer: 'Sent because a password reset was requested on sunilbishnoi.co.in/admin.' }),
    text: `Your admin password reset code: ${safe}

It works once and expires in ${minutes} minutes. Never share it. If you didn't ask for this, ignore this email.`,
  };
}

export function testEmail(to) {
  const body = `
${p(`If you can read this, emails from your website are working. New enquiry alerts will arrive at <b style="color:${C.ink};">${esc(to)}</b>, and people who leave their email get a confirmation automatically.`)}
${p('Nothing else to do.', `font-size:14px;color:${C.ink3};`)}`;
  return {
    subject: 'Test email from your website ✔',
    html: shell({ preheader: 'Emails from your website are working.', label: 'Admin panel', heading: 'Email is working', bodyHtml: body, footer: 'Sent from Settings → Send test email.' }),
    text: `Emails from your website are working. Alerts go to ${to}.`,
  };
}

// ---- 5. Invoice to a client ----
const money = (paise) => '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
const dmy = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('-') : '');

export function invoiceEmail(inv, s, site) {
  const first = String(inv.client_name || '').split(/\s+/)[0] || 'there';
  const paid = inv.status === 'paid';
  const total = money(inv.amount_paise);
  const rows = [
    ['Invoice', inv.number],
    ['Issued', dmy(inv.issue_date)],
    [paid ? 'Paid on' : 'Due by', paid ? dmy(inv.paid_on) : dmy(inv.due_date)],
    ['For', inv.description],
  ];
  // GST / discount breakdown (only lines that apply).
  const half = inv.gst_rate ? inv.gst_rate / 2 : 0;
  const cg = Math.floor((inv.tax_paise || 0) / 2);
  const taxRows = [
    ...(inv.subtotal_paise != null && (inv.discount_paise || inv.tax_paise) ? [['Subtotal', money(inv.subtotal_paise)]] : []),
    ...(inv.discount_paise ? [['Discount', '− ' + money(inv.discount_paise)]] : []),
    ...(inv.tax_mode === 'intra' ? [[`CGST ${half}%`, money(cg)], [`SGST ${half}%`, money(inv.tax_paise - cg)]] : []),
    ...(inv.tax_mode === 'inter' ? [[`IGST ${inv.gst_rate}%`, money(inv.tax_paise)]] : []),
  ];
  rows.push(...taxRows);
  const payLines = [];
  if (s.upi_id) payLines.push(['UPI', s.upi_id]);
  if (s.bank_details) payLines.push(['Bank transfer', s.bank_details]);
  const amountBox = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 22px;border-radius:12px;background:${paid ? '#eef5ef' : C.claySoft};">
<tr><td style="padding:16px 18px;font-family:${SANS};font-size:13px;color:${paid ? C.ok : C.clayDeep};font-weight:bold;">${paid ? 'Paid in full' : 'Amount due'}<br><span style="font-family:${SERIF};font-size:30px;font-weight:normal;color:${C.ink};">${total}</span></td>
<td align="right" style="padding:16px 18px;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.ink2};">${paid ? 'Thank you!' : `Please pay by<br><b style="color:${C.ink};">${dmy(inv.due_date)}</b>`}</td></tr></table>`;
  const pay = paid ? '' : payLines.length
    ? `<p style="margin:0 0 10px;font-family:${SERIF};font-size:20px;color:${C.ink};">How to pay</p>${detailsTable(payLines)}${p(`Please mention <b style="color:${C.ink};">${esc(inv.number)}</b> with your payment.`, 'font-size:14px;')}`
    : p(`Reply to this email or message me and I’ll share the payment details. Please mention <b style="color:${C.ink};">${esc(inv.number)}</b> with your payment.`, 'font-size:15px;');
  const body = `
${p(`Hi ${esc(first)}, ${paid ? 'thank you — this is the receipt for your payment.' : 'here is your invoice. The details are below.'}`)}
${amountBox}
${detailsTable(rows)}
${pay}
${s.invoice_note ? p(esc(s.invoice_note), `font-size:14px;color:${C.ink3};`) : ''}
${s.gstin ? p(`GSTIN: ${esc(s.gstin)}`, `font-size:13px;color:${C.ink3};`) : ''}
${p('Questions about this invoice? Just reply to this email.', 'margin-bottom:18px;')}
${signature(site)}`;
  const subject = paid ? `Receipt ${inv.number} · ${total} paid` : `Invoice ${inv.number} from ${s.business_name} · ${total} due ${dmy(inv.due_date)}`;
  const text = [
    `Hi ${first},`, '', paid ? `Thank you — this is the receipt for invoice ${inv.number}.` : `Here is invoice ${inv.number}.`, '',
    `Amount: ${total}`, ...taxRows.map(([k, v]) => `${k}: ${v}`), `Issued: ${dmy(inv.issue_date)}`, paid ? `Paid on: ${dmy(inv.paid_on)}` : `Due by: ${dmy(inv.due_date)}`, `For: ${inv.description}`,
    ...(!paid && s.upi_id ? ['', `UPI: ${s.upi_id}`] : []), ...(!paid && s.bank_details ? [`Bank transfer: ${s.bank_details}`] : []),
    ...(s.gstin ? ['', `GSTIN: ${s.gstin}`] : []), '', 'Questions? Just reply to this email.', '', s.business_name, site,
  ].join(String.fromCharCode(10));
  return {
    subject,
    html: shell({ preheader: paid ? `${total} received — thank you.` : `${total} due by ${dmy(inv.due_date)}.`, label: paid ? 'Receipt' : 'Invoice', heading: paid ? 'Payment received' : `Invoice ${inv.number}`, bodyHtml: body, footer: `Sent by ${esc(s.business_name)} about your website.` }),
    text,
  };
}

// ---- ZeptoMail sender ----
// Docs: https://www.zoho.com/zeptomail/help/api/email-sending.html
// Header-safe values: one line, no control characters, length-capped. Addresses must be a single plain address.
const oneLine = (v, max) => String(v ?? '').replace(/[\u0000-\u001F\u007F\u2028\u2029]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, max);
const ADDR_RE = /^[^\s@<>()[\]\,;:"]+@[^\s@<>()[\]\,;:"]+\.[a-z]{2,}$/i;
const addr = (v) => { const a = String(v ?? '').trim(); if (!ADDR_RE.test(a) || a.length > 254) throw new Error('Refusing to send: invalid email address.'); return a; };

export async function sendZepto(env, { to, toName, cc, subject, html, text, replyTo }) {
  const host = env.ZEPTO_HOST || 'api.zeptomail.in';
  if (!/^api\.zeptomail\.(in|com|eu)$/.test(host)) throw new Error('ZEPTO_HOST must be a ZeptoMail API host.');
  const token = String(env.ZEPTOMAIL_TOKEN).trim().replace(/^Zoho-enczapikey\s+/i, '');
  const fromName = oneLine(env.MAIL_FROM_NAME || 'Sunil Bishnoi', 80);
  const res = await fetch(`https://${host}/v1.1/email`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Zoho-enczapikey ${token}` },
    // Don't hang a request on a slow mail API.
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      from: { address: addr(env.MAIL_FROM), name: fromName },
      to: [{ email_address: { address: addr(to), name: oneLine(toName, 80) } }],
      ...(cc ? { cc: [{ email_address: { address: addr(cc), name: fromName } }] } : {}),
      ...(replyTo ? { reply_to: [{ address: addr(replyTo.address), name: oneLine(replyTo.name, 80) }] } : {}),
      subject: oneLine(subject, 200),
      htmlbody: html,
      textbody: text,
      track_clicks: false,
      track_opens: false,
    }),
  });
  // Only the status and a short, token-free part of the reply are kept for the log / admin screen.
  if (!res.ok) throw new Error(`ZeptoMail ${res.status}: ${oneLine(await res.text(), 300).replaceAll(token, '[token]')}`);
}

// One place decides who gets what for an enquiry:
// customer gave an email -> ONE email to the customer, owner in CC (reply comes to the owner);
// no customer email      -> the owner gets the alert with the full details.
export async function sendLeadEmails(env, lead, site, opts = {}) {
  const owner = String(opts.alertEmail || env.LEAD_NOTIFY_TO || 'contact@sunilbishnoi.co.in').trim();
  if (!env.ZEPTOMAIL_TOKEN || !env.MAIL_FROM) return { status: 'skipped', error: 'ZEPTOMAIL_TOKEN or MAIL_FROM not set' };
  try {
    if (lead.email && opts.sendAck !== false) {
      const c = customerAck(lead, site);
      const cc = owner.toLowerCase() === String(lead.email).toLowerCase() ? null : owner;
      await sendZepto(env, { to: lead.email, toName: lead.name, cc, subject: c.subject, html: c.html, text: c.text, replyTo: { address: owner, name: env.MAIL_FROM_NAME || 'Sunil Bishnoi' } });
      return { status: 'both-sent', error: null };
    }
    const a = ownerAlert(lead);
    await sendZepto(env, { to: owner, subject: a.subject, html: a.html, text: a.text });
    return { status: 'alert-sent', error: null };
  } catch (e) {
    return { status: 'failed', error: String(e.message).slice(0, 500) };
  }
}

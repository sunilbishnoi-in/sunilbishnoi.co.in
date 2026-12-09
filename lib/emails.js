// Email templates + ZeptoMail sender.
// Table layout and inline styles only: that's what Gmail, Outlook and phone mail apps render reliably.
// Same look as the website: warm paper background, white card, near-black text, one clay accent, serif headings.

const C = {
  page: '#f3f1ea', card: '#ffffff', soft: '#faf8f3', ink: '#141413', ink2: '#3d3d3a', ink3: '#6b6a64',
  rule: '#e8e4d8', clay: '#c6613f', clayDeep: '#b4532f', claySoft: '#f7e8e0', ok: '#3f6b4a',
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const p = (html, extra = '') => `<p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:1.65;color:${C.ink2};${extra}">${html}</p>`;

function shell({ preheader, label, heading, bodyHtml, footer }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};">
<tr><td align="center" style="padding:28px 12px 36px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;">
    <tr><td style="padding:0 4px 18px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="30" height="30" style="width:30px;height:30px;background:${C.clay};border-radius:7px;text-align:center;vertical-align:bottom;font-size:0;line-height:0;">
          <div style="width:14px;height:7px;margin:0 auto 9px;background:#faf9f5;border-radius:7px 7px 0 0;"></div>
        </td>
        <td style="padding-left:10px;font-family:${SERIF};font-size:19px;font-weight:bold;color:${C.ink};">Sunil Bishnoi</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.rule};border-top:4px solid ${C.clay};border-radius:14px;padding:34px 30px 30px;">
      <div style="display:inline-block;background:${C.claySoft};color:${C.clayDeep};font-family:${SANS};font-size:12px;font-weight:bold;letter-spacing:.4px;padding:5px 10px;border-radius:99px;margin:0 0 16px;">${esc(label)}</div>
      <h1 style="margin:0 0 18px;font-family:${SERIF};font-size:27px;line-height:1.25;font-weight:normal;color:${C.ink};">${esc(heading)}</h1>
      ${bodyHtml}
    </td></tr>
    <tr><td style="padding:20px 8px 0;font-family:${SANS};font-size:12px;line-height:1.7;color:${C.ink3};text-align:center;">${footer}<br>Sunil Bishnoi · Web developer · Rajasthan, India</td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function detailsTable(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.soft};border:1px solid ${C.rule};border-radius:10px;margin:4px 0 24px;">
${rows.map(([k, v], i) => `<tr>
  <td valign="top" style="padding:12px 14px;${i ? `border-top:1px solid ${C.rule};` : ''}font-family:${SANS};font-size:13px;color:${C.ink3};width:105px;">${esc(k)}</td>
  <td valign="top" style="padding:12px 14px 12px 0;${i ? `border-top:1px solid ${C.rule};` : ''}font-family:${SANS};font-size:15px;line-height:1.5;color:${C.ink};font-weight:600;word-break:break-word;">${esc(v).replace(/\n/g, '<br>')}</td>
</tr>`).join('')}
</table>`;
}

const button = (href, text, ghost = false) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;margin:0 8px 10px 0;"><tr><td style="background:${ghost ? C.card : C.clayDeep};border:1px solid ${ghost ? C.rule : C.clayDeep};border-radius:10px;"><a href="${esc(href)}" style="display:inline-block;padding:13px 22px;font-family:${SANS};font-size:15px;font-weight:bold;color:${ghost ? C.ink : '#ffffff'};text-decoration:none;border-radius:10px;">${esc(text)}</a></td></tr></table>`;

const steps = (items) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
${items.map(([t, d], i) => `<tr>
  <td valign="top" width="34" style="padding:0 0 14px;"><div style="width:26px;height:26px;line-height:26px;border-radius:13px;background:${C.claySoft};color:${C.clayDeep};text-align:center;font-family:${SANS};font-size:13px;font-weight:bold;">${i + 1}</div></td>
  <td valign="top" style="padding:2px 0 14px;font-family:${SANS};font-size:15px;line-height:1.55;color:${C.ink2};"><b style="color:${C.ink};">${esc(t)}</b><br>${esc(d)}</td>
</tr>`).join('')}
</table>`;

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
    ['Reference', lead.ref],
  ].filter(([, v]) => v);
  const firstName = lead.name.split(/\s+/)[0];
  const wa = `https://wa.me/${waNumber(lead.phone)}?text=${encodeURIComponent(`Hi ${firstName}, this is Sunil — thanks for your website enquiry.`)}`;
  const body = `
${p(`Received ${esc(lead.receivedAt)}. They were told you’d reply within <b style="color:${C.ink};">24 hours</b>.`)}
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
${p(`Hi ${esc(firstName)}, thank you for getting in touch. I’ve received your request and will call or WhatsApp you on <b style="color:${C.ink};">${esc(lead.phone)}</b> within 24 hours (Monday to Saturday).`)}
${detailsTable(rows)}
<p style="margin:0 0 14px;font-family:${SERIF};font-size:19px;color:${C.ink};">What happens next</p>
${steps([
    ['A short call', '10–15 minutes to understand your business and what you need.'],
    ['A fixed quote, the same day', 'Written down, with no hidden costs.'],
    ['A preview link in 2–3 days', 'Check it on your phone and tell me what to change. You pay the balance only when you’re happy.'],
  ])}
${p('Questions in the meantime? Just reply to this email — it comes straight to me.', 'margin-bottom:22px;')}
<p style="margin:0;font-family:${SERIF};font-size:18px;color:${C.ink};">Sunil Bishnoi</p>
<p style="margin:2px 0 0;font-family:${SANS};font-size:14px;color:${C.ink3};"><a href="https://${esc(site)}" style="color:${C.clayDeep};text-decoration:none;">${esc(site)}</a></p>`;
  return {
    subject: `Got your request, ${firstName} (${lead.ref})`,
    html: shell({ preheader: `I’ll contact you on ${lead.phone} within 24 hours.`, label: 'Request received', heading: `Thanks, ${firstName} — I’ll be in touch soon.`, bodyHtml: body, footer: `You’re getting this one-off email because you sent an enquiry at ${esc(site)}. It’s not a mailing list.` }),
    text: `Hi ${firstName},\n\nThank you for getting in touch. I'll contact you on ${lead.phone} within 24 hours (Mon–Sat).\n\nReference: ${lead.ref}\nYou need: ${NEED[lead.need]}\nOption: ${PLAN[lead.plan]}\n\nWhat happens next:\n1. A short call to understand your business.\n2. A fixed quote, the same day.\n3. A preview link in 2–3 days.\n\nQuestions? Just reply to this email.\n\nSunil Bishnoi\n${site}`,
  };
}

// ---- 3. Admin password reset ----
export function passwordReset({ link, country, minutes }) {
  const body = `
${p('Someone (hopefully you) asked to reset the password for the admin panel. Click the button below to choose a new one.')}
${button(link, 'Choose a new password')}
${p(`This link works once and expires in <b style="color:${C.ink};">${minutes} minutes</b>. After you reset, every device that was logged in is signed out.`, 'margin-top:10px;')}
${p(`If you didn’t ask for this, ignore this email — your password stays the same.${country ? ` The request came from: ${esc(country)}.` : ''}`, `font-size:14px;color:${C.ink3};`)}`;
  return {
    subject: 'Reset your admin password',
    html: shell({ preheader: `Link expires in ${minutes} minutes.`, label: 'Admin panel', heading: 'Reset your password', bodyHtml: body, footer: 'Sent because a password reset was requested on sunilbishnoi.co.in/admin.' }),
    text: `Reset your admin password:\n${link}\n\nThe link works once and expires in ${minutes} minutes. If you didn't ask for this, ignore this email.`,
  };
}

// ---- 4. Test email from the admin panel ----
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

// ---- ZeptoMail sender ----
// Docs: https://www.zoho.com/zeptomail/help/api/email-sending.html
export async function sendZepto(env, { to, toName, cc, subject, html, text, replyTo }) {
  const host = env.ZEPTO_HOST || 'api.zeptomail.in';
  const token = String(env.ZEPTOMAIL_TOKEN).trim().replace(/^Zoho-enczapikey\s+/i, '');
  const res = await fetch(`https://${host}/v1.1/email`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Zoho-enczapikey ${token}` },
    body: JSON.stringify({
      from: { address: String(env.MAIL_FROM).trim(), name: env.MAIL_FROM_NAME || 'Sunil Bishnoi' },
      to: [{ email_address: { address: to, name: toName || '' } }],
      ...(cc ? { cc: [{ email_address: { address: cc, name: env.MAIL_FROM_NAME || 'Sunil Bishnoi' } }] } : {}),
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

// One place decides who gets what for an enquiry:
// customer gave an email -> ONE email to the customer, owner in CC (reply comes to the owner);
// no customer email      -> the owner gets the alert with the full details.
export async function sendLeadEmails(env, lead, site) {
  const owner = String(env.LEAD_NOTIFY_TO || 'contact@sunilbishnoi.co.in').trim();
  if (!env.ZEPTOMAIL_TOKEN || !env.MAIL_FROM) return { status: 'skipped', error: 'ZEPTOMAIL_TOKEN or MAIL_FROM not set' };
  try {
    if (lead.email) {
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

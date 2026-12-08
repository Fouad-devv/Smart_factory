<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Réinitialisation du mot de passe — ColdChain</title>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
</head>
<body style="margin:0;padding:0;background:#EEF2FF;font-family:'Segoe UI',system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;">

<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EEF2FF;">
  <tr>
    <td align="center" style="padding:40px 16px;">

      <!-- Card -->
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFFFF;border-radius:16px;box-shadow:0 4px 24px rgba(26,86,219,0.10);overflow:hidden;">

        <!-- Header gradient band -->
        <tr>
          <td style="background:linear-gradient(135deg,#1143B4 0%,#1A56DB 50%,#2563EB 100%);padding:32px 40px;text-align:center;">
            <!-- Lock icon -->
            <table cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 16px;">
              <tr>
                <td style="width:56px;height:56px;background:rgba(255,255,255,0.15);border-radius:14px;text-align:center;vertical-align:middle;padding:10px;">
                  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                  </svg>
                </td>
              </tr>
            </table>
            <div style="color:#FFFFFF;font-size:22px;font-weight:800;letter-spacing:-0.4px;">ColdChain</div>
            <div style="color:rgba(255,255,255,0.75);font-size:13px;margin-top:4px;">Smart Factory Monitoring</div>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:36px 40px 32px;">
            <h1 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#0F172A;letter-spacing:-0.3px;">
              Réinitialisation du mot de passe
            </h1>
            <p style="margin:0 0 24px;font-size:14px;color:#64748B;line-height:1.6;">
              Bonjour <strong style="color:#0F172A;">${user.firstName!user.username}</strong>,<br>
              Nous avons reçu une demande de réinitialisation de votre mot de passe. Cliquez sur le bouton ci-dessous pour en choisir un nouveau.
            </p>

            <!-- CTA Button -->
            <table cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                <td align="center" style="padding:4px 0 28px;">
                  <!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${link}" style="height:48px;width:260px;v-text-anchor:middle;" arcsize="21%" fillcolor="#1A56DB" strokecolor="#1A56DB"><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><center><![endif]-->
                  <a href="${link}"
                    style="display:inline-block;background:#1A56DB;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;padding:14px 32px;border-radius:10px;letter-spacing:0.01em;line-height:1;">
                    Réinitialiser mon mot de passe
                  </a>
                  <!--[if mso]></center></v:textbox></v:roundrect><![endif]-->
                </td>
              </tr>
            </table>

            <!-- Warning notice -->
            <div style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:8px;padding:12px 16px;margin-bottom:24px;">
              <p style="margin:0;font-size:12px;color:#78350F;line-height:1.5;">
                ⏱ Ce lien expire dans <strong>${linkExpirationFormatter(linkExpiration)}</strong>. Si vous n'avez pas demandé de réinitialisation, ignorez cet e-mail — votre mot de passe reste inchangé.
              </p>
            </div>

            <!-- Fallback URL -->
            <p style="margin:0;font-size:12px;color:#94A3B8;line-height:1.6;">
              Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br>
              <a href="${link}" style="color:#1A56DB;word-break:break-all;">${link}</a>
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#F8FAFF;border-top:1px solid #E1E9F8;padding:20px 40px;text-align:center;">
            <p style="margin:0;font-size:11px;color:#94A3B8;line-height:1.6;">
              © 2024 SmartFactory &middot; ColdChain Platform<br>
              Cet e-mail a été envoyé automatiquement, merci de ne pas y répondre.
            </p>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>

</body>
</html>

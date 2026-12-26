"""Plain-language HTML login + consent screen for OAuth 2.1 connectors."""
from html import escape


def render_consent_page(
    *,
    req_id: str,
    csrf_token: str,
    client_name: str,
    error: str = "",
    email: str = "",
) -> str:
    safe_client = escape(client_name or "An AI assistant")
    safe_req = escape(req_id)
    safe_csrf = escape(csrf_token)
    safe_email = escape(email)
    error_html = f'<p class="error" role="alert">{escape(error)}</p>' if error else ""

    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Connect {safe_client} · Twiggy Genie</title>
  <style>
    :root {{ color-scheme: dark; }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 16px;
      background: #100f0e; color: #f6f1e9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }}
    main {{
      width: 100%; max-width: 420px; background: #1a1816; border: 1px solid #2e2a26;
      border-radius: 16px; padding: 24px;
    }}
    .brand {{ display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 15px; }}
    .mark {{
      width: 28px; height: 28px; border-radius: 8px; background: #ffb52e; color: #1b1204;
      display: grid; place-items: center; font-weight: 900; font-size: 15px;
    }}
    h1 {{ margin: 18px 0 6px; font-size: 21px; line-height: 1.25; }}
    .sub {{ margin: 0 0 16px; color: #a59d92; font-size: 14px; line-height: 1.45; }}
    ul {{
      margin: 0 0 18px; padding: 12px 14px 12px 30px; background: #1f1d1a;
      border-radius: 12px; font-size: 13.5px; line-height: 1.55; color: #e5dfd5;
    }}
    label {{ display: grid; gap: 6px; margin-bottom: 12px; font-size: 13.5px; font-weight: 600; }}
    input {{
      width: 100%; height: 42px; padding: 0 12px; border-radius: 10px;
      border: 1px solid #413c36; background: #100f0e; color: #f6f1e9; font-size: 16px;
    }}
    input:focus {{ outline: 2px solid #ffb52e; outline-offset: 1px; border-color: #ffb52e; }}
    .error {{
      margin: 0 0 12px; padding: 10px 12px; border-radius: 10px;
      background: #2b1714; color: #ff8f7a; font-size: 13.5px;
    }}
    .actions {{ display: flex; gap: 10px; margin-top: 16px; }}
    button {{
      height: 44px; border-radius: 10px; font-size: 15px; font-weight: 700; cursor: pointer;
      border: 1px solid #413c36; background: transparent; color: #f6f1e9; padding: 0 18px;
    }}
    button.primary {{ flex: 1; background: #ffb52e; color: #1b1204; border-color: #ffb52e; }}
    .demo {{ margin-top: 16px; padding-top: 14px; border-top: 1px solid #2e2a26; }}
    .demo p {{ margin: 0 0 8px; font-size: 12.5px; color: #a59d92; }}
    .demo-row {{ display: flex; gap: 8px; }}
    .demo button {{ flex: 1; height: 36px; font-size: 13px; font-weight: 600; padding: 0 10px; }}
  </style>
</head>
<body>
  <main>
    <div class="brand"><span class="mark">T</span>Twiggy Genie</div>
    <h1>Connect {safe_client}</h1>
    <p class="sub">Sign in to let <strong>{safe_client}</strong> order food with your Twiggy account:</p>
    <ul>
      <li>Search restaurants and menus</li>
      <li>Manage your cart and apply coupons</li>
      <li>View your saved delivery addresses</li>
      <li>Place and track food orders as you</li>
    </ul>
    {error_html}
    <form method="post" action="/oauth/consent">
      <input type="hidden" name="req" value="{safe_req}" />
      <input type="hidden" name="csrf" value="{safe_csrf}" />
      <label>Email
        <input id="email" name="email" type="email" autocomplete="username" value="{safe_email}" placeholder="demo@twiggy.in" />
      </label>
      <label>Password
        <input id="password" name="password" type="password" autocomplete="current-password" placeholder="Enter your password" />
      </label>
      <div class="actions">
        <button type="submit" name="decision" value="deny">Cancel</button>
        <button class="primary" type="submit" name="decision" value="approve">Approve</button>
      </div>
    </form>
    <div class="demo">
      <p>Try a demo account</p>
      <div class="demo-row">
        <button type="button" onclick="fill('demo@twiggy.in','demo1234')">Demo</button>
        <button type="button" onclick="fill('priya@twiggy.in','priya1234')">Priya</button>
      </div>
    </div>
  </main>
  <script>
    function fill(e, p) {{
      document.getElementById('email').value = e;
      document.getElementById('password').value = p;
    }}
  </script>
</body>
</html>"""

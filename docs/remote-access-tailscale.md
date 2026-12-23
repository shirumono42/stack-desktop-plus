# Remote access from your phone with Tailscale

Stack already serves its UI to a browser while the desktop app runs
(**Settings › Web access**). On your home Wi-Fi, "Allow other devices on this
network" and the QR code are enough. Away from home, Stack can use
[Tailscale](https://tailscale.com) so your phone reaches the computer over your
private tailnet. Nothing is opened to the internet.

This is opt-in. Stack changes nothing on your computer or in Tailscale until you
turn it on and confirm.

## What you need

- Tailscale installed and signed in on the computer running Stack, and on the
  phone, with both in the same tailnet.
- For the HTTPS link (recommended): the `tailscale` command-line tool. It ships
  with the Windows and macOS apps and the Linux package. MagicDNS and HTTPS
  certificates must be enabled for your tailnet. If they are not, Tailscale
  gives you a link to turn them on (see below).

## Set it up

1. Open **Settings › Web access** and make sure **Serve Stack in a browser** is on.
2. Turn on **Allow my Tailscale devices**.
   - This does not change Tailscale. It only makes Stack require the access
     token on every request, including requests arriving through
     `127.0.0.1`. That matters because Tailscale Serve forwards tailnet traffic
     to Stack through loopback.
   - Stack then checks Tailscale (read-only `tailscale status --json` and
     `tailscale serve status --json`) and shows this device's name and state.
3. Choose a link:
   - **Private HTTPS (recommended).** Press **Set up HTTPS…**. Stack shows the
     exact command it will run:

     ```
     tailscale serve --bg --https=443 http://127.0.0.1:<port>
     ```

     Press **Run command** to run it. You get
     `https://<device>.<tailnet>.ts.net/?token=…` and a QR code.
   - **Plain HTTP over the tailnet.** Also turn on **Allow other devices on this
     network**. Stack then shows `http://<device>.<tailnet>.ts.net:<port>/?token=…`
     (or the `100.x.y.z` address without MagicDNS) and a QR code. WireGuard
     encrypts the traffic end to end, but the browser treats the page as
     insecure, so some browser features may be limited. Use HTTPS when you can.
4. On the phone, scan the QR code with the camera, or copy the link. The link
   carries the token. On first load Stack stores it and removes it from the
   address bar, so you don't need to type or edit anything. Add the page to the
   home screen if you like.

Your existing LAN setup works as before. The LAN toggle, port and LAN QR code
behave the same whether or not Tailscale access is on.

## If Tailscale asks you to enable something

When Serve or HTTPS certificates are not yet enabled for your tailnet,
`tailscale serve` prints an admin-console link and waits. Stack stops waiting
after a few seconds and shows **Open Tailscale admin**. Enable the feature
there, return to Stack, and press **Set up HTTPS…** again.

On Linux, a non-root user may need operator rights first:
`sudo tailscale set --operator=$USER`.

## Turning it off

- **Stop HTTPS sharing** runs `tailscale serve --https=443 off`. Stack only does
  this when port 443 is serving Stack itself.
- Serve keeps running after Stack quits. Phones then get an error page until
  Stack is running again. Use **Stop HTTPS sharing** to remove it for good.
- Turning off **Allow my Tailscale devices** stops showing links. If the HTTPS
  share is still on, stop it first; otherwise every request still needs the
  token, which anyone holding the link already has.

## Safety rules Stack follows

- **No Funnel.** Stack never runs `tailscale funnel`. If Funnel is on for port
  443 of this computer, Settings hides the HTTPS link and QR code and shows a
  warning with the command that turns it off.
- **No surprise changes.** Discovery is read-only. The only command that changes
  your machine runs after you confirm it on the desktop, and only on the
  desktop: the Serve commands are not available over the browser bridge.
- **No overwriting.** If port 443 already serves something else in Tailscale,
  Stack leaves it alone and says so.
- **The token is always required.** With Tailscale access on, the token is
  required even on loopback. Any request that arrives through a proxy
  (`X-Forwarded-For`, `Forwarded`, `Tailscale-User-Login`, or
  `Tailscale-Headers-Info` headers) must also carry the token, even when the
  Tailscale toggle is off. This covers a Serve config you set up by hand.
  Treat the link like a password: anyone on your tailnet who has it can browse
  and edit your library.

## Audio on a phone

Stack uses data-saving previews by default on phones, on Tailscale links, and
when the browser advertises Save-Data. Install FFmpeg on the computer running
Stack. The first request converts the audio to 64 kb/s AAC-LC (M4A) and saves it
in a bounded disk cache on that computer. Later requests reuse the cached copy
until the original changes or the cache evicts it. The first request can take
longer than a cache hit. If conversion fails, Stack does not silently send the
original file.

To change the quality without editing the URL, open **Settings › Web audio ›
Preview quality** in the phone's browser and choose **Auto**, **Data Saver**, or
**Original**. This preference applies only to that browser. The sample editor
still uses the original file, so avoid opening it on a metered connection if
you only want to preview audio.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| "Tailscale was not found" | Install Tailscale, or make sure its CLI is installed (Linux: the `tailscale` package). Then press **Check again**. |
| "Tailscale is NeedsLogin/Stopped" | Open the Tailscale app on the computer and connect. |
| "Port 443 … already serves something else" | Use the HTTP link, or remove the other Serve config yourself. |
| HTTPS page shows "502 Bad Gateway" | Stack isn't running, or its port changed. Start Stack, or stop and set up HTTPS again after changing the port. |
| `401 unauthorized` on the phone | Open the full link from Settings again. It includes the token. |

## Limitations

- HTTPS uses port 443 of the computer's tailnet name. Only one Stack instance
  per computer can use it, and Stack won't share 443 with another Serve config.
- Stop HTTPS sharing **before** changing Stack's port, then set it up again.
  If you already changed the port, restore the previous port in Stack first;
  otherwise Stack cannot distinguish the old share from another service.
- Setup needs the `tailscale` CLI. Without the CLI, Stack can still find the
  machine's `100.x` tailnet address and offer the plain HTTP link when LAN
  access is on.
- Older Tailscale versions (before the `serve --bg` syntax, about 1.52) are
  not supported for HTTPS setup. Update Tailscale.

## 開発版のビルドと起動

Windows でリポジトリ配下に `stack.exe` をビルドすると、フォルダの整合性ラベル（Low Mandatory Level）がバイナリにも継承され、`%APPDATA%\app.stack.desktop` へ書き込めず「アクセスが拒否されました (os error 5)」や `readonly database` エラーが発生する場合があります。

開発版をビルドする際は、リポジトリ外の `%LOCALAPPDATA%\stack-desktop-plus-build` へ出力するスクリプトを使用してください。

```powershell
# デバッグビルド
powershell -ExecutionPolicy Bypass -File scripts/build-local.ps1

# リリースビルド
powershell -ExecutionPolicy Bypass -File scripts/build-local.ps1 -Release
```

完了後、出力された `%LOCALAPPDATA%\stack-desktop-plus-build\stack.exe` を起動します。

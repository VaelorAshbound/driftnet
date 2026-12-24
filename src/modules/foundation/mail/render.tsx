// One look for every mail (DN-19, ADR 0010): tables and styles on each tag,
// because mail programs drop the rest. The day's colours (docs/design/
// tokens.md); a program with a dark mode turns them itself. No picture and no
// script: opening a mail tells nobody.
import type { CSSProperties } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { Mail } from "./messages.ts"

const INK = "#111216"
const BRAND = "#64459c"
const FONT = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

const styles = {
  page: { margin: 0, padding: 0, backgroundColor: "#ebe3f3" },
  around: { padding: "32px 16px", fontFamily: FONT, color: INK },
  card: {
    width: "100%",
    maxWidth: "480px",
    margin: "0 auto",
    backgroundColor: "#ffffff",
    borderRadius: "24px",
  },
  inside: { padding: "32px 28px" },
  name: { margin: "0 0 24px", fontSize: "15px", fontWeight: 600, color: BRAND },
  title: {
    margin: "0 0 16px",
    fontSize: "24px",
    lineHeight: "30px",
    fontWeight: 650,
    letterSpacing: "-0.01em",
  },
  line: { margin: "0 0 16px", fontSize: "16px", lineHeight: "24px" },
  button: {
    display: "inline-block",
    margin: "8px 0 24px",
    padding: "14px 24px",
    borderRadius: "999px",
    backgroundColor: BRAND,
    color: "#ffffff",
    fontSize: "16px",
    fontWeight: 600,
    textDecoration: "none",
  },
  small: { margin: 0, fontSize: "13px", lineHeight: "20px", color: "#2e3038" },
  address: { color: BRAND, wordBreak: "break-all" },
} satisfies Record<string, CSSProperties>

function MailPage({ subject, lines, action }: Mail) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width" />
        <title>{subject}</title>
      </head>
      <body style={styles.page}>
        <div style={styles.around}>
          <table
            role="presentation"
            cellPadding={0}
            cellSpacing={0}
            style={styles.card}
          >
            <tbody>
              <tr>
                <td align="left" style={styles.inside}>
                  <p style={styles.name}>Driftnet</p>
                  <h1 style={styles.title}>{subject}</h1>
                  {lines.map((line) => (
                    <p key={line} style={styles.line}>
                      {line}
                    </p>
                  ))}
                  {action && (
                    <>
                      <a href={action.link} style={styles.button}>
                        {action.label}
                      </a>
                      <p style={styles.small}>
                        The button doesn&apos;t work? Copy this address into
                        your browser:{" "}
                        <a href={action.link} style={styles.address}>
                          {action.link}
                        </a>
                      </p>
                    </>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </body>
    </html>
  )
}

export function renderMail(mail: Mail): { html: string; text: string } {
  const { subject, lines, action } = mail
  const link = action ? [`${action.label}:\n${action.link}`] : []
  return {
    html: `<!DOCTYPE html>${renderToStaticMarkup(<MailPage {...mail} />)}`,
    text: [subject, ...lines, ...link, "Driftnet"].join("\n\n"),
  }
}

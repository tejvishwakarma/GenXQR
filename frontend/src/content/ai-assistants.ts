import type { GuideSection } from "./generator-guides"

/**
 * /ai-assistants (pages/marketing/AIAssistantsPage.tsx): using GenXQR from
 * Claude, ChatGPT and other apps through the MCP server
 * (backend/src/routes/mcp.ts). Keep in step with that file: only its nine tools,
 * and only what they return — no print image, no design changes. It needs API
 * access (Pro and up, so the trial too), and each call counts against the
 * monthly API quota.
 *
 * The connection steps were checked against Anthropic's and OpenAI's own help
 * pages on STEPS_CHECKED. Their menus change: check again before editing the
 * date, and change the short version in APIDocsPage (#integrations-mcp) with it.
 */

export const MCP_URL = "https://genxqr.com/v1/mcp"
export const STEPS_CHECKED = "27 December 2026"

/** GenXQR's page in Glama's directory. The GitHub lists of MCP servers only accept
 *  a server whose website links to its Glama page, so keep the link on this page. */
export const GLAMA_URL = "https://glama.ai/mcp/connectors/com.genxqr/qr-codes"

export const CLAUDE_HELP = "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp"
export const CHATGPT_HELP = "https://help.openai.com/en/articles/12584461-developer-mode-apps-and-full-mcp-client-support-in-chatgpt"

/** Things to say, and what the assistant does with each. */
export const PROMPTS: { say: string; does: string }[] = [
  {
    say: "Make a QR code that opens our Diwali menu page and put it in the Diwali folder.",
    does: "Creates a dynamic code in your account and files it. You can change where it goes later without reprinting.",
  },
  {
    say: "Which of my QR codes got the most scans this week?",
    does: "Reads the last 7 days for your codes and ranks them.",
  },
  {
    say: "Point the ‘Front window’ code at the new offers page.",
    does: "Changes the link behind the code. The print on your window stays the same.",
  },
  {
    say: "The summer offer is over. Switch off every code tagged summer.",
    does: "Finds the codes by their tag and turns each one off. You can turn them back on.",
  },
  {
    say: "Compare scans at my Andheri and Bandra shops over the last 30 days.",
    does: "Uses your places, so each shop's codes are counted together.",
  },
  {
    say: "Write a short report of last month's scans by city that I can send to my client.",
    does: "Turns the scan figures into a few plain sentences or a table.",
  },
]

export type ToolKind = "Reads" | "Changes" | "Deletes"

/** The MCP server's tools, in plain words. */
export const TOOLS: { name: string; what: string; kind: ToolKind }[] = [
  { name: "list_qr_codes", what: "Lists your codes, newest first. Finds them by name, tag, type, folder or place.", kind: "Reads" },
  { name: "get_qr_code", what: "Opens one code: its content, settings and the link it holds.", kind: "Reads" },
  { name: "get_qr_analytics", what: "Scans over the last 1 to 90 days, by day, country, city, device and browser.", kind: "Reads" },
  { name: "list_folders", what: "Lists your folders.", kind: "Reads" },
  { name: "list_places", what: "Lists your places: the shops, counters or sites where codes are printed.", kind: "Reads" },
  { name: "create_qr_code", what: "Makes a new dynamic code, of any of the 20 types.", kind: "Changes" },
  { name: "update_qr_code", what: "Changes a code's name, content, tags, folder or place. The print keeps working.", kind: "Changes" },
  { name: "set_qr_code_active", what: "Switches a code on or off.", kind: "Changes" },
  { name: "delete_qr_code", what: "Deletes a code and its scan history for good.", kind: "Deletes" },
]

export const AI_SECTIONS: GuideSection[] = [
  {
    heading: "You stay in control",
    blocks: [
      {
        list: [
          "You sign in on genxqr.com and choose Allow. The assistant never sees your GenXQR password.",
          "Every tool is labelled as reading or changing, so an assistant can ask you before it changes anything. How often it asks is a setting in the assistant, not in GenXQR.",
          "Changes appear in your GenXQR activity log, like any change made in the dashboard.",
          "You can disconnect an app at any time: in the dashboard, open API Keys and look under Connected AI apps.",
          "If you use API keys, give each assistant its own, so you can cancel one without touching the others.",
        ],
      },
      "Two things to know before you connect. Deleting a code can't be undone, and printed copies stop working, so read that request before you approve it. And whatever the assistant reads, such as code names, links and scan totals, becomes part of your chat with it, under that company's privacy terms.",
    ],
  },
  {
    heading: "What it can't do",
    blocks: [
      {
        list: [
          "It doesn't hand you an image to print. The assistant gives you the code's link; open the code in your dashboard to download it as PNG, SVG or PDF.",
          "It doesn't change colours, logos or frames. Design your codes in the editor.",
          "It doesn't set up smart routing, A/B tests, passwords or bulk uploads. Those are in the dashboard, and in part of the [API](/api-docs).",
          "It doesn't take payments or see who paid. For UPI codes, GenXQR counts scans only.",
        ],
      },
    ],
  },
  {
    heading: "Which plan you need",
    blocks: [
      "Connecting an assistant needs API access, which comes with the Pro plan (₹799 a month) and above. The 14-day free trial is on Pro and needs no card, so you can try it first. There is no extra charge for the connection: what the assistant does counts towards your plan's monthly API calls, 10,000 on Pro. See [plans and limits](/pricing).",
      "Only want one simple code? You don't need an assistant or an account. The [free QR code generator](/generate) makes one in your browser.",
    ],
  },
]

export const AI_FAQS: { q: string; a: string }[] = [
  {
    q: "Can ChatGPT or Claude make a QR code?",
    a: "With GenXQR connected, yes. You ask in plain words and the assistant creates a dynamic QR code in your GenXQR account. You can change where the code goes after printing, and see how many people scanned it.",
  },
  {
    q: "What is an MCP server?",
    a: "MCP (Model Context Protocol) is an open standard that lets AI assistants use other services. GenXQR's MCP server is the address an assistant connects to so it can list, create and change your QR codes and read their scans. Its address is https://genxqr.com/v1/mcp.",
  },
  {
    q: "Do I need to know how to code?",
    a: "Not for Claude or ChatGPT. You paste the server address into their settings, sign in to GenXQR and choose Allow. Claude Code and Cursor are tools for developers, and need one command or a few lines of settings.",
  },
  {
    q: "Does it work on the free version of Claude?",
    a: "Yes, on Claude's side: Anthropic lets Free users add one custom connector (checked in December 2026). On GenXQR's side you need the Pro plan or higher, or the 14-day free trial.",
  },
  {
    q: "Can the assistant delete my QR codes by mistake?",
    a: "It has a delete tool, which is labelled as one that changes your data so the assistant can ask you first. Keep that confirmation switched on in your assistant. A deleted code can't be brought back. Switching a code off instead can be undone.",
  },
  {
    q: "Can the assistant send me the QR code image for printing?",
    a: "No. It gives you the link the code holds. To print it, open the code in your GenXQR dashboard and download it as PNG, SVG or PDF.",
  },
  {
    q: "How do I disconnect an assistant?",
    a: "In your GenXQR dashboard, open API Keys, find the app under Connected AI apps and remove it. It loses access to your codes. You can also remove the connector inside the assistant.",
  },
]

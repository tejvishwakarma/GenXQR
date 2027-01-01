import type { ReactNode } from "react"
import { ArrowRight, ExternalLink } from "lucide-react"
import { SEOMeta } from "@/components/SEOMeta"
import { PageHero } from "@/components/marketing/PageHero"
import { MktButton, MktContainer } from "@/components/marketing/ui"
import { CopyButton } from "@/components/marketing/CopyButton"
import { FaqAccordion } from "@/components/marketing/FaqAccordion"
import { GuideSections, faqJsonLd } from "@/components/marketing/GuideContent"
import {
  AI_FAQS, AI_SECTIONS, CHATGPT_HELP, CLAUDE_HELP, GLAMA_URL, MCP_URL, PROMPTS, STEPS_CHECKED, TOOLS, type ToolKind,
} from "@/content/ai-assistants"
import { cn } from "@/lib/utils"

/**
 * /ai-assistants — GenXQR's MCP server for people who don't write code: what to
 * ask, how to connect each assistant, what it may do. The developer version is
 * /api-docs#integrations-mcp. Text lives in content/ai-assistants.ts.
 */

const SITE = "https://genxqr.com"
const PATH = "/ai-assistants"
const TITLE = "QR Code MCP Server for Claude and ChatGPT"
const DESCRIPTION =
  "Connect GenXQR to Claude, ChatGPT or Cursor and make dynamic QR codes, change their links and read scan reports by asking. Setup steps, example prompts and limits."

const JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": TITLE,
    "url": `${SITE}${PATH}`,
    "description": DESCRIPTION,
    "about": { "@type": "Thing", "name": "QR code MCP server for AI assistants" },
  },
  faqJsonLd(AI_FAQS),
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": SITE },
      { "@type": "ListItem", "position": 2, "name": "AI assistants", "item": `${SITE}${PATH}` },
    ],
  },
]

const CLAUDE_CODE = `claude mcp add --transport http genxqr ${MCP_URL} \\
  --header "Authorization: Bearer YOUR_API_KEY"`

const CURSOR_JSON = `{
  "mcpServers": {
    "genxqr": {
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer YOUR_API_KEY" }
    }
  }
}`

const KIND_STYLE: Record<ToolKind, string> = {
  Reads: "border-line text-ink-soft",
  Changes: "border-accent/30 bg-accent-soft text-accent-ink dark:text-violet-300",
  Deletes: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
}

function ConnectCard({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-paper-pure p-6">
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      <p className="mt-1 text-sm text-ink-soft">{note}</p>
      {children}
    </div>
  )
}

function Steps({ children }: { children: ReactNode }) {
  return <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-ink-soft marker:font-semibold marker:text-accent">{children}</ol>
}

function Code({ code, what }: { code: string; what: string }) {
  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
      <div className="flex justify-end border-b border-zinc-800 p-2"><CopyButton text={code} what={what} onDark /></div>
      <pre tabIndex={0} aria-label={what} className="overflow-x-auto p-4 font-mono [color-scheme:dark] text-xs leading-relaxed text-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60">{code}</pre>
    </div>
  )
}

function HelpLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 py-1 text-sm text-accent underline underline-offset-2 hover:text-accent-ink">
      {children} <ExternalLink size={13} aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
    </a>
  )
}

/** One exchange, so the idea is clear before any setup. */
function ExampleChat() {
  return (
    <figure className="mx-auto max-w-2xl rounded-[24px] border border-line bg-paper-pure p-5 text-left shadow-card md:p-7">
      <figcaption className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-soft">An example chat</figcaption>
      <p className="mt-4 ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-accent dark:bg-[#5B4BFF] px-4 py-3 text-[15px] leading-relaxed text-white">
        <span className="sr-only">You: </span>Our menu page moved to example.com/menu. Update the table QR codes.
      </p>
      <div className="mt-3 max-w-[92%] rounded-2xl rounded-bl-md border border-line bg-paper px-4 py-3 text-[15px] leading-relaxed text-ink">
        <span className="sr-only">Assistant: </span>
        <p>I found 2 codes tagged &ldquo;tables&rdquo;: Indoor tables and Terrace. Shall I point both to example.com/menu?</p>
      </div>
      <p className="mt-3 ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-accent dark:bg-[#5B4BFF] px-4 py-3 text-[15px] leading-relaxed text-white">
        <span className="sr-only">You: </span>Yes
      </p>
      <div className="mt-3 max-w-[92%] rounded-2xl rounded-bl-md border border-line bg-paper px-4 py-3 text-[15px] leading-relaxed text-ink">
        <span className="sr-only">Assistant: </span>
        <p>Done. Both now open example.com/menu. The printed codes stay the same, so there is nothing to reprint.</p>
      </div>
    </figure>
  )
}

export default function AIAssistantsPage() {
  return (
    <div className="pb-8">
      <SEOMeta title={TITLE} description={DESCRIPTION} url={PATH} jsonLd={JSON_LD} />

      <PageHero
        eyebrow="QR code MCP server"
        title={<>Manage your QR codes <span className="text-accent">from Claude or ChatGPT</span></>}
        intro="Connect GenXQR to the AI assistant you already use. Then ask it to make a QR code, change where one goes, or tell you which got the most scans."
        actions={
          <>
            <MktButton href="#connect" variant="accent" size="lg">See how to connect <ArrowRight size={18} /></MktButton>
            <MktButton href="/signup" variant="outline" size="lg">Start free for 14 days</MktButton>
          </>
        }
      >
        <ExampleChat />
      </PageHero>

      <MktContainer>
        <section className="mx-auto max-w-5xl">
          <h2 className="text-2xl font-bold text-ink">What you can ask</h2>
          <p className="mt-2 text-ink-soft">Use your own words. These are starting points to copy.</p>
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
            {PROMPTS.map((p, i) => (
              <li key={p.say} className="flex flex-col rounded-2xl border border-line bg-paper-pure p-5">
                <p className="font-semibold leading-snug text-ink">&ldquo;{p.say}&rdquo;</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{p.does}</p>
                <CopyButton text={p.say} what={`example ${i + 1}`} className="mt-auto pt-4" />
              </li>
            ))}
          </ul>
        </section>

        <section id="connect" className="mx-auto mt-16 max-w-5xl scroll-mt-28">
          <h2 className="text-2xl font-bold text-ink">Connect your assistant</h2>
          <p className="mt-2 text-ink-soft">Every assistant needs the same address:</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/30 bg-accent-soft px-5 py-4">
            <code className="min-w-0 break-all font-mono text-[15px] text-ink">{MCP_URL}</code>
            <CopyButton text={MCP_URL} what="the server address" />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <ConnectCard title="Claude" note="On the web and in the desktop app. No key needed: you sign in.">
              <Steps>
                <li>Open <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2 hover:text-accent-ink">Connectors<span className="sr-only"> (opens in a new tab)</span></a> in Claude.</li>
                <li>Select <strong className="font-semibold text-ink">Add</strong>, then <strong className="font-semibold text-ink">Add custom connector</strong>.</li>
                <li>Paste the address above and continue. Keep the sign-in option Claude marks as detected, and leave any client ID and secret empty.</li>
                <li>Select <strong className="font-semibold text-ink">Add</strong>, then <strong className="font-semibold text-ink">Connect</strong>. Sign in to GenXQR and choose <strong className="font-semibold text-ink">Allow</strong>.</li>
              </Steps>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">On a Team or Enterprise plan, an Owner adds the connector first. Then each person connects their own GenXQR account.</p>
              <HelpLink href={CLAUDE_HELP}>Claude&rsquo;s own instructions</HelpLink>
            </ConnectCard>

            <ConnectCard title="ChatGPT" note="On the web, where your plan allows custom MCP servers. You sign in, no key.">
              <Steps>
                <li>Open <a href="https://chatgpt.com/plugins" target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2 hover:text-accent-ink">Plugins<span className="sr-only"> (opens in a new tab)</span></a> in ChatGPT.</li>
                <li>Select the plus button, then <strong className="font-semibold text-ink">Add custom MCP server</strong>.</li>
                <li>Name it GenXQR, paste the address above as the server URL and choose OAuth sign-in.</li>
                <li>Read OpenAI&rsquo;s risk notice, accept it if you agree, and select <strong className="font-semibold text-ink">Create as a plugin</strong>.</li>
                <li>Install the plugin, sign in to GenXQR and choose <strong className="font-semibold text-ink">Allow</strong>.</li>
              </Steps>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">OpenAI&rsquo;s help page lists this for ChatGPT Business, Enterprise and Edu. In a Business workspace, an admin or owner has to add it.</p>
              <HelpLink href={CHATGPT_HELP}>ChatGPT&rsquo;s own instructions</HelpLink>
            </ConnectCard>

            <ConnectCard title="Claude Code" note="One command, with an API key from your GenXQR dashboard (API Keys).">
              <Code code={CLAUDE_CODE} what="the Claude Code command" />
            </ConnectCard>

            <ConnectCard title="Cursor" note="Add this to mcp.json, with an API key from your GenXQR dashboard (API Keys).">
              <Code code={CURSOR_JSON} what="the Cursor settings" />
            </ConnectCard>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-ink-soft">
            Steps checked on {STEPS_CHECKED}. Assistants move their menus often, so follow their own instructions if something looks different.
            Another MCP app? Use the same address, with sign-in or an <a href="/api-docs#integrations-mcp" className="text-accent underline underline-offset-2 hover:text-accent-ink">API key</a>.
          </p>
        </section>

        <section className="mx-auto mt-16 max-w-5xl">
          <h2 className="text-2xl font-bold text-ink">What the assistant can use</h2>
          <p className="mt-2 text-ink-soft">Nine tools. Five only read, three change something, and one deletes.</p>
          <ul className="mt-6 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-paper-pure">
            {TOOLS.map((t) => (
              <li key={t.name} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-3.5 md:grid-cols-[13rem_1fr_auto]">
                <code className="font-mono text-[13px] text-ink">{t.name}</code>
                <span className="order-last col-span-2 text-sm leading-relaxed text-ink-soft md:order-none md:col-span-1">{t.what}</span>
                <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-medium", KIND_STYLE[t.kind])}>{t.kind}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm leading-relaxed text-ink-soft">
            GenXQR&rsquo;s MCP server is also listed on <a href={GLAMA_URL} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2 hover:text-accent-ink">Glama<span className="sr-only"> (opens in a new tab)</span></a>, a public directory of MCP servers.
          </p>
        </section>

        <GuideSections sections={AI_SECTIONS} className="mt-16" />

        <section className="mx-auto mt-16 max-w-3xl">
          <h2 className="mb-6 text-2xl font-bold text-ink">Questions</h2>
          <FaqAccordion items={AI_FAQS} />
        </section>

        <section className="mx-auto mt-16 max-w-3xl rounded-[24px] border border-line bg-paper-pure px-6 py-10 text-center">
          <h2 className="font-display text-2xl font-bold text-ink md:text-3xl">Try it with your own codes</h2>
          <p className="mt-3 text-ink-soft">14 days on the Pro plan, no credit card. Connect your assistant as soon as you have signed up.</p>
          <div className="mt-6 flex justify-center">
            <MktButton href="/signup" variant="accent" size="lg">Start free <ArrowRight size={18} /></MktButton>
          </div>
        </section>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs text-ink-soft">
          Claude is a product of Anthropic, ChatGPT of OpenAI and Cursor of Anysphere. GenXQR is not affiliated with or endorsed by them.
        </p>
      </MktContainer>
    </div>
  )
}

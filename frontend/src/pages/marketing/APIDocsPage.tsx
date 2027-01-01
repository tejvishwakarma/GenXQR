import { useState, useRef, useEffect } from "react"
import { Link } from "react-router-dom"
import {
  Copy, Check, Key, ChevronRight, Menu, X,
  BookOpen, Shield, Zap, AlertTriangle, Radio,
  List, Plus, Eye, Pencil, Trash2, BarChart2, Power, ScanLine, Plug, ExternalLink, MapPin,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { SEOMeta } from "@/components/SEOMeta"
import {
  INTEGRATION_ACTIONS, INTEGRATION_NOTES, INTEGRATION_REQUIREMENTS, INTEGRATION_TRIGGERS,
  MAKE_INVITE_URL, MAKE_STEPS, N8N_STEPS, SCAN_FIELDS, ZAPIER_INVITE_URL, ZAPIER_STEPS,
  CHATGPT_DESKTOP_STEPS, CHATGPT_MCP_FIXES, CHATGPT_WEB_STEPS, CLAUDE_MCP_STEPS, MCP_URL,
} from "@/lib/integrations"

// ─── Types ────────────────────────────────────────────────────────────────────

type Lang = "curl" | "node" | "python"

interface Field {
  name: string
  type: string
  required?: boolean
  desc: string
}

interface Endpoint {
  id: string
  method: "GET" | "POST" | "PATCH" | "DELETE"
  path: string
  summary: string
  description: string
  queryParams?: Field[]
  bodyParams?: Field[]
  responseFields: Field[]
  codes: { code: string; desc: string }[]
  examples: Record<Lang, string>
  responseExample: string
}

// ─── Colour helpers ───────────────────────────────────────────────────────────

const METHOD_COLOR: Record<string, string> = {
  GET:    "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
  POST:   "text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/30",
  PATCH:  "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30",
  DELETE: "text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/30",
}

// ─── Navigation ───────────────────────────────────────────────────────────────

const NAV = [
  {
    group: "Getting Started",
    icon: <BookOpen size={13} />,
    items: [
      { id: "introduction",   label: "Introduction" },
      { id: "authentication", label: "Authentication" },
      { id: "rate-limits",    label: "Rate Limits" },
      { id: "errors",         label: "Error Codes" },
      { id: "pagination",     label: "Pagination" },
    ],
  },
  {
    group: "Integrations",
    icon: <Plug size={13} />,
    items: [
      { id: "integrations",        label: "Overview" },
      { id: "integrations-zapier", label: "Zapier" },
      { id: "integrations-make",   label: "Make" },
      { id: "integrations-n8n",    label: "n8n" },
      { id: "integrations-mcp",    label: "AI assistants (MCP)" },
    ],
  },
  {
    group: "QR Codes",
    icon: <Key size={13} />,
    items: [
      { id: "ep-list",   label: "List QR Codes" },
      { id: "ep-create", label: "Create QR Code" },
      { id: "ep-get",    label: "Get QR Code" },
      { id: "ep-update", label: "Update QR Code" },
      { id: "ep-toggle", label: "Toggle QR Code" },
      { id: "ep-delete", label: "Delete QR Code" },
    ],
  },
  {
    group: "Analytics",
    icon: <BarChart2 size={13} />,
    items: [
      { id: "ep-analytics", label: "QR Analytics" },
      { id: "ep-scans",     label: "List Scans" },
      { id: "ep-places",    label: "List Places" },
    ],
  },
  {
    group: "Webhooks",
    icon: <Radio size={13} />,
    items: [
      { id: "webhooks-overview", label: "Overview" },
      { id: "webhooks-events",   label: "Events & Payloads" },
      { id: "webhooks-verify",   label: "Signature Verification" },
      { id: "ep-wh-list",        label: "List Webhooks" },
      { id: "ep-wh-create",      label: "Subscribe" },
      { id: "ep-wh-get",         label: "Get Webhook" },
      { id: "ep-wh-delete",      label: "Unsubscribe" },
      { id: "ep-events",         label: "List Events" },
    ],
  },
]

// ─── Endpoint data ────────────────────────────────────────────────────────────

const ENDPOINTS: Endpoint[] = [
  {
    id: "ep-list",
    method: "GET",
    path: "/v1/qr",
    summary: "List QR Codes",
    description: "Returns a paginated list of the QR codes in your account, newest first by default. Use query parameters to filter, sort and paginate.",
    queryParams: [
      { name: "page",         type: "integer", desc: "Page number, 1-indexed. Default: 1" },
      { name: "limit",        type: "integer", desc: "Results per page. Default: 20. Max: 50" },
      { name: "type",         type: "string",  desc: "Filter by QR type (URL, PDF, WIFI, VCARD, …)" },
      { name: "search",       type: "string",  desc: "Matches QR code names or place names (partial, case-insensitive), an exact tag or a place's location ID" },
      { name: "placeId",      type: "string",  desc: "Only codes at this place (ids from List Places), or none for codes without a place" },
      { name: "updatedSince", type: "string",  desc: "ISO 8601 timestamp — only QR codes updated at or after this time" },
      { name: "sort",         type: "string",  desc: "createdAt (default) or updatedAt — newest first" },
    ],
    responseFields: [
      { name: "data",                  type: "array",   desc: "Array of QR code objects" },
      { name: "pagination.page",       type: "integer", desc: "Current page number" },
      { name: "pagination.limit",      type: "integer", desc: "Results per page" },
      { name: "pagination.total",      type: "integer", desc: "Total number of matching QR codes" },
      { name: "pagination.totalPages", type: "integer", desc: "Total number of pages" },
      { name: "pagination.hasNext",    type: "boolean", desc: "Whether a later page exists" },
      { name: "pagination.hasPrev",    type: "boolean", desc: "Whether an earlier page exists" },
    ],
    codes: [
      { code: "200", desc: "Success — list returned" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "403", desc: "Your plan does not include API access (Pro or higher)" },
      { code: "422", desc: "Invalid query parameter" },
      { code: "429", desc: "Rate limit or monthly quota exceeded" },
    ],
    examples: {
      curl: `curl "https://genxqr.com/v1/qr?page=1&limit=20" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const res = await fetch('https://genxqr.com/v1/qr?page=1&limit=20', {
  headers: {
    'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\`
  }
})
const { data, pagination } = await res.json()`,
      python: `import requests, os

res = requests.get(
    'https://genxqr.com/v1/qr',
    params={'page': 1, 'limit': 20},
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)
data = res.json()`,
    },
    responseExample: `{
  "success": true,
  "data": [
    {
      "id": "clxxxxxxxxxxxxxxxx",
      "name": "Restaurant Menu",
      "type": "URL",
      "category": "DYNAMIC",
      "slug": "aB3dE5fG",
      "tags": ["menu"],
      "scanCount": 1243,
      "isActive": true,
      "createdAt": "2025-04-01T10:00:00.000Z",
      "updatedAt": "2025-04-14T08:30:00.000Z"
    }
  ],
  "pagination": {
    "total": 42,
    "page": 1,
    "limit": 20,
    "totalPages": 3,
    "hasNext": true,
    "hasPrev": false
  }
}`,
  },
  {
    id: "ep-create",
    method: "POST",
    path: "/v1/qr",
    summary: "Create QR Code",
    description: "Creates a new QR code. It is assigned a unique slug which is embedded in the scannable URL (https://genxqr.com/r/<slug>). New QR codes are active immediately.",
    bodyParams: [
      { name: "name",     type: "string",  required: true,  desc: "Display name for the QR code (max 200 characters)" },
      { name: "type",     type: "string",  required: true,  desc: "QR type. One of: URL, PDF, VIDEO, LINKS, SOCIAL_MEDIA, VCARD, IMAGE_GALLERY, BUSINESS, APP, MP3, MENU, WIFI, WHATSAPP, INSTAGRAM, FACEBOOK, COUPON, UPI, GOOGLE_REVIEW, EVENT, FORM" },
      { name: "content",  type: "object",                   desc: "Type-specific content, wrapped as { data: { … } }. See Content Schemas below." },
      { name: "category", type: "string",                   desc: "DYNAMIC (default) or STATIC" },
      { name: "tags",     type: "string[]",                 desc: "Up to 10 tags, max 50 characters each" },
      { name: "placeId",  type: "string",                   desc: "The place it is printed at (an id from List Places). Scans are then counted for that place" },
      { name: "design",   type: "object",                   desc: "Colours, dot and corner styles, logo and frame — same fields as design in Get QR Code" },
      { name: "settings", type: "object",                   desc: "Optional: password, activeFrom, activeUntil, scanLimit, fallbackUrl, fbPixelId, gaId, gtmId, linkedinPartnerId, tiktokPixelId" },
    ],
    responseFields: [
      { name: "id",        type: "string",  desc: "Unique QR code ID (CUID)" },
      { name: "name",      type: "string",  desc: "QR code display name" },
      { name: "slug",      type: "string",  desc: "Short identifier embedded in the scan URL" },
      { name: "type",      type: "string",  desc: "QR type" },
      { name: "category",  type: "string",  desc: "STATIC or DYNAMIC" },
      { name: "isActive",  type: "boolean", desc: "Whether the QR code is currently active" },
      { name: "createdAt", type: "string",  desc: "ISO 8601 creation timestamp" },
    ],
    codes: [
      { code: "201", desc: "QR code created successfully" },
      { code: "400", desc: "Expiry date is beyond your current subscription period" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "403", desc: "QR code limit reached, or your plan lacks API access or expiry dates" },
      { code: "422", desc: "Validation error — check request body" },
      { code: "429", desc: "Rate limit or monthly quota exceeded" },
    ],
    examples: {
      curl: `curl -X POST https://genxqr.com/v1/qr \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Product Launch",
    "type": "URL",
    "content": {
      "data": {
        "url": "https://yourproduct.com/launch"
      }
    },
    "tags": ["marketing", "product"]
  }'`,
      node: `const res = await fetch('https://genxqr.com/v1/qr', {
  method: 'POST',
  headers: {
    'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    name: 'Product Launch',
    type: 'URL',
    content: { data: { url: 'https://yourproduct.com/launch' } },
    tags: ['marketing', 'product']
  })
})
const { data } = await res.json()
console.log('Scan URL:', \`https://genxqr.com/r/\${data.slug}\`)`,
      python: `import requests, os

res = requests.post(
    'https://genxqr.com/v1/qr',
    headers={
        'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}",
        'Content-Type': 'application/json'
    },
    json={
        'name': 'Product Launch',
        'type': 'URL',
        'content': {'data': {'url': 'https://yourproduct.com/launch'}},
        'tags': ['marketing', 'product']
    }
)
data = res.json()['data']
print(f"Scan URL: https://genxqr.com/r/{data['slug']}")`,
    },
    responseExample: `{
  "success": true,
  "data": {
    "id": "clxxxxxxxxxxxxxxxx",
    "name": "Product Launch",
    "type": "URL",
    "category": "DYNAMIC",
    "slug": "xY7zW9qR",
    "tags": ["marketing", "product"],
    "scanCount": 0,
    "isActive": true,
    "createdAt": "2025-04-14T10:00:00.000Z",
    "updatedAt": "2025-04-14T10:00:00.000Z"
  }
}`,
  },
  {
    id: "ep-get",
    method: "GET",
    path: "/v1/qr/:id",
    summary: "Get QR Code",
    description: "Retrieves a single QR code by its ID, including its content and design configuration.",
    responseFields: [
      { name: "id",        type: "string",  desc: "Unique QR code ID" },
      { name: "name",      type: "string",  desc: "Display name" },
      { name: "slug",      type: "string",  desc: "Scan URL slug" },
      { name: "type",      type: "string",  desc: "QR type" },
      { name: "scanCount", type: "integer", desc: "Total number of scans recorded" },
      { name: "content",   type: "object",  desc: "Type-specific content data" },
      { name: "design",    type: "object",  desc: "Visual design configuration" },
      { name: "isActive",  type: "boolean", desc: "Active state" },
    ],
    codes: [
      { code: "200", desc: "QR code found and returned" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "404", desc: "QR code not found or belongs to another account" },
    ],
    examples: {
      curl: `curl https://genxqr.com/v1/qr/clxxxxxxxxxxxxxxxx \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const id = 'clxxxxxxxxxxxxxxxx'
const res = await fetch(\`https://genxqr.com/v1/qr/\${id}\`, {
  headers: {
    'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\`
  }
})
const { data } = await res.json()`,
      python: `import requests, os

qr_id = 'clxxxxxxxxxxxxxxxx'
res = requests.get(
    f'https://genxqr.com/v1/qr/{qr_id}',
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)
data = res.json()['data']`,
    },
    responseExample: `{
  "success": true,
  "data": {
    "id": "clxxxxxxxxxxxxxxxx",
    "name": "Product Launch",
    "type": "URL",
    "category": "DYNAMIC",
    "slug": "xY7zW9qR",
    "scanCount": 57,
    "isActive": true,
    "content": {
      "data": {
        "url": "https://yourproduct.com/launch"
      }
    },
    "design": {
      "dotStyle": "rounded",
      "primaryColor": "#7c3aed",
      "backgroundColor": "#ffffff"
    },
    "createdAt": "2025-04-14T10:00:00.000Z",
    "updatedAt": "2025-04-14T10:00:00.000Z"
  }
}`,
  },
  {
    id: "ep-update",
    method: "PATCH",
    path: "/v1/qr/:id",
    summary: "Update QR Code",
    description: "Updates an existing QR code. Only the fields you provide are changed — all others remain untouched. For dynamic QR codes, new content applies from the next scan, without reprinting. This endpoint does not change isActive — use Toggle QR Code for that.",
    bodyParams: [
      { name: "name",     type: "string",   desc: "New display name" },
      { name: "content",  type: "object",   desc: "New type-specific content, as { data: { … } }. Replaces existing content entirely." },
      { name: "tags",     type: "string[]", desc: "Replace the tag list (max 10)" },
      { name: "placeId",  type: "string",   desc: "Move it to another place (null for none). Scans already recorded stay with the place they happened at" },
      { name: "design",   type: "object",   desc: "Design fields to change — fields you omit keep their current value" },
      { name: "settings", type: "object",   desc: "password (\"\" removes it), activeFrom, activeUntil (ISO 8601, null to clear), scanLimit (null to clear), fallbackUrl, fbPixelId, gaId, gtmId, linkedinPartnerId, tiktokPixelId" },
    ],
    responseFields: [
      { name: "id",        type: "string",  desc: "QR code ID" },
      { name: "updatedAt", type: "string",  desc: "ISO 8601 timestamp of the update" },
      { name: "…",         type: "",        desc: "Plus every other field returned by Get QR Code" },
    ],
    codes: [
      { code: "200", desc: "QR code updated successfully" },
      { code: "400", desc: "Expiry date is beyond your current subscription period" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "403", desc: "Your plan lacks API access, expiry dates or QR frames" },
      { code: "404", desc: "QR code not found" },
      { code: "422", desc: "Validation error — check request body" },
    ],
    examples: {
      curl: `curl -X PATCH https://genxqr.com/v1/qr/clxxxxxxxxxxxxxxxx \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "content": {
      "data": {
        "url": "https://yourproduct.com/new-page"
      }
    },
    "settings": { "scanLimit": 500 }
  }'`,
      node: `const res = await fetch(\`https://genxqr.com/v1/qr/\${id}\`, {
  method: 'PATCH',
  headers: {
    'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    content: { data: { url: 'https://yourproduct.com/new-page' } },
    settings: { scanLimit: 500 }
  })
})
const { data } = await res.json()`,
      python: `res = requests.patch(
    f'https://genxqr.com/v1/qr/{qr_id}',
    headers={
        'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}",
        'Content-Type': 'application/json'
    },
    json={
        'content': {'data': {'url': 'https://yourproduct.com/new-page'}},
        'settings': {'scanLimit': 500}
    }
)`,
    },
    responseExample: `{
  "success": true,
  "data": {
    "id": "clxxxxxxxxxxxxxxxx",
    "name": "Product Launch",
    "type": "URL",
    "slug": "xY7zW9qR",
    "isActive": true,
    "scanLimit": 500,
    "updatedAt": "2025-04-14T11:30:00.000Z"
  }
}`,
  },
  {
    id: "ep-toggle",
    method: "PATCH",
    path: "/v1/qr/:id/toggle",
    summary: "Toggle QR Code",
    description: "Switches a QR code between active and inactive, and sends a qr.updated webhook event. When an inactive code is scanned, the visitor sees the deactivated page — or the code's fallback URL, if it has one. A code paused because your plan ended can only be switched back on by renewing.",
    responseFields: [
      { name: "id",       type: "string",  desc: "QR code ID" },
      { name: "isActive", type: "boolean", desc: "The new active state" },
      { name: "slug",     type: "string",  desc: "Scan URL slug" },
    ],
    codes: [
      { code: "200", desc: "Active state flipped" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "403", desc: "Code was paused because your plan ended — renew to switch it back on" },
      { code: "404", desc: "QR code not found" },
    ],
    examples: {
      curl: `curl -X PATCH https://genxqr.com/v1/qr/clxxxxxxxxxxxxxxxx/toggle \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const res = await fetch(\`https://genxqr.com/v1/qr/\${id}/toggle\`, {
  method: 'PATCH',
  headers: {
    'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\`
  }
})
const { data } = await res.json()
console.log('Active:', data.isActive)`,
      python: `res = requests.patch(
    f'https://genxqr.com/v1/qr/{qr_id}/toggle',
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)
print('Active:', res.json()['data']['isActive'])`,
    },
    responseExample: `{
  "success": true,
  "data": {
    "id": "clxxxxxxxxxxxxxxxx",
    "isActive": false,
    "slug": "xY7zW9qR"
  }
}`,
  },
  {
    id: "ep-delete",
    method: "DELETE",
    path: "/v1/qr/:id",
    summary: "Delete QR Code",
    description: "Permanently deletes a QR code and all its associated scan data. This action is irreversible. If you only want to stop a QR code from accepting scans without losing data, use Toggle QR Code instead.",
    responseFields: [
      { name: "(none)", type: "", desc: "Success returns 204 No Content with an empty body" },
    ],
    codes: [
      { code: "204", desc: "QR code permanently deleted" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "404", desc: "QR code not found" },
    ],
    examples: {
      curl: `curl -X DELETE https://genxqr.com/v1/qr/clxxxxxxxxxxxxxxxx \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const res = await fetch(\`https://genxqr.com/v1/qr/\${id}\`, {
  method: 'DELETE',
  headers: {
    'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\`
  }
})
// res.status === 204 — no response body`,
      python: `res = requests.delete(
    f'https://genxqr.com/v1/qr/{qr_id}',
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)
# res.status_code == 204 — no response body`,
    },
    responseExample: `HTTP/1.1 204 No Content`,
  },
  {
    id: "ep-analytics",
    method: "GET",
    path: "/v1/qr/:id/analytics",
    summary: "QR Analytics",
    description: "Returns scan analytics for a specific QR code: all-time totals, a daily timeline for the requested number of days, and breakdowns by device, OS, browser, country and city.",
    queryParams: [
      { name: "days", type: "integer", desc: "Days covered by the timeline and breakdowns. Default: 30. Values above 90 are treated as 90" },
    ],
    responseFields: [
      { name: "totalScans",     type: "integer", desc: "All-time scan count, repeat scans included" },
      { name: "uniqueScans",    type: "integer", desc: "All-time unique scans — repeats from the same IP and browser within 4 hours count once" },
      { name: "scansToday",     type: "integer", desc: "Scans in the current UTC day" },
      { name: "scansThisWeek",  type: "integer", desc: "Scans in the last 7 days" },
      { name: "scansThisMonth", type: "integer", desc: "Scans in the last 30 days" },
      { name: "timeline",       type: "array",   desc: "Daily scan counts ({ date, count }) for the requested period" },
      { name: "byDevice",       type: "array",   desc: "Scan counts by deviceType: MOBILE, TABLET, DESKTOP, UNKNOWN" },
      { name: "byOS",           type: "array",   desc: "Scan counts per operating system" },
      { name: "byBrowser",      type: "array",   desc: "Scan counts per browser" },
      { name: "byCountry",      type: "array",   desc: "Top 20 countries ({ country, countryCode, count })" },
      { name: "byCity",         type: "array",   desc: "Top 20 cities ({ city, region, country, countryCode, count })" },
      { name: "recentScans",    type: "array",   desc: "Latest 50 scans with time, IP, location, device, OS, browser and referrer" },
    ],
    codes: [
      { code: "200", desc: "Analytics returned" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "404", desc: "QR code not found" },
      { code: "422", desc: "days is not a whole number of 1 or more" },
    ],
    examples: {
      curl: `curl "https://genxqr.com/v1/qr/clxxxxxxxxxxxxxxxx/analytics?days=30" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const res = await fetch(
  \`https://genxqr.com/v1/qr/\${id}/analytics?days=30\`,
  {
    headers: {
      'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\`
    }
  }
)
const { data } = await res.json()
console.log('Total scans:', data.totalScans)`,
      python: `res = requests.get(
    f'https://genxqr.com/v1/qr/{qr_id}/analytics',
    params={'days': 30},
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)
analytics = res.json()['data']
print('Total scans:', analytics['totalScans'])`,
    },
    responseExample: `{
  "success": true,
  "data": {
    "totalScans": 1243,
    "uniqueScans": 987,
    "scansToday": 18,
    "scansThisWeek": 140,
    "scansThisMonth": 512,
    "timeline": [
      { "date": "2025-04-13", "count": 42 },
      { "date": "2025-04-14", "count": 18 }
    ],
    "byDevice": [
      { "deviceType": "MOBILE", "count": 890 },
      { "deviceType": "DESKTOP", "count": 290 }
    ],
    "byOS": [{ "os": "Android", "count": 610 }],
    "byBrowser": [{ "browser": "Chrome", "count": 720 }],
    "byCountry": [
      { "country": "India", "countryCode": "IN", "count": 830 }
    ],
    "byCity": [
      { "city": "Mumbai", "region": "Maharashtra", "country": "India", "countryCode": "IN", "count": 214 }
    ],
    "recentScans": [ … ]
  }
}`,
  },
  {
    id: "ep-scans",
    method: "GET",
    path: "/v1/qr/:id/scans",
    summary: "List Scans",
    description: "Returns individual scans for a QR code, newest first. Each scan has a stable id, so polling integrations can de-duplicate.",
    queryParams: [
      { name: "limit", type: "integer", desc: "Number of scans to return. Default: 25. Max: 100" },
      { name: "since", type: "string",  desc: "ISO 8601 timestamp — only scans at or after this time" },
    ],
    responseFields: [
      { name: "data",                type: "array",  desc: "Array of scan objects" },
      { name: "data[].id",           type: "string", desc: "Scan ID" },
      { name: "data[].scannedAt",    type: "string", desc: "ISO 8601 scan time" },
      { name: "data[].country",      type: "string", desc: "Country, with countryCode, city and region alongside" },
      { name: "data[].deviceType",   type: "string", desc: "MOBILE, TABLET, DESKTOP or UNKNOWN" },
      { name: "data[].os / browser", type: "string", desc: "Operating system and browser" },
      { name: "data[].referrer",     type: "string", desc: "Referer header, if the scanner sent one" },
      { name: "data[].isUnique",     type: "boolean", desc: "False for a repeat scan from the same device within 4 hours" },
      { name: "data[].placeName",    type: "string", desc: "The code's place when it was scanned, with placeId and placeCode (its location ID); null if none" },
    ],
    codes: [
      { code: "200", desc: "Scans returned" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "404", desc: "QR code not found" },
      { code: "422", desc: "Invalid query parameter" },
    ],
    examples: {
      curl: `curl "https://genxqr.com/v1/qr/clxxxxxxxxxxxxxxxx/scans?limit=25" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const res = await fetch(
  \`https://genxqr.com/v1/qr/\${id}/scans?limit=25\`,
  { headers: { 'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\` } }
)
const { data } = await res.json()`,
      python: `res = requests.get(
    f'https://genxqr.com/v1/qr/{qr_id}/scans',
    params={'limit': 25},
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)
scans = res.json()['data']`,
    },
    responseExample: `{
  "success": true,
  "data": [
    {
      "id": "clyyyyyyyyyyyyyyyy",
      "qrId": "clxxxxxxxxxxxxxxxx",
      "scannedAt": "2025-04-14T10:30:00.000Z",
      "country": "India",
      "countryCode": "IN",
      "city": "Mumbai",
      "region": "Maharashtra",
      "deviceType": "MOBILE",
      "os": "Android",
      "browser": "Chrome",
      "referrer": null,
      "isUnique": true,
      "placeId": "clzzzzzzzzzzzzzzzz",
      "placeName": "Millennium City Centre Metro",
      "placeCode": "DEL-MCC-01"
    }
  ]
}`,
  },
  {
    id: "ep-places",
    method: "GET",
    path: "/v1/places",
    summary: "List Places",
    description: "Returns the places in your account — the spots your codes are printed at — with how many codes each has and how many scans each got. Use a place's id as placeId when creating or updating a code. Places are added in the dashboard (Places) or from a bulk upload's place column.",
    responseFields: [
      { name: "data[].id",           type: "string",  desc: "Place ID" },
      { name: "data[].name",         type: "string",  desc: "Place name" },
      { name: "data[].code",         type: "string",  desc: "Your location ID for it, or null" },
      { name: "data[].city / address", type: "string", desc: "Where it is, if set" },
      { name: "data[].lat / lng",    type: "number",  desc: "Map pin, if set" },
      { name: "data[].codeCount",    type: "integer", desc: "Codes at this place now" },
      { name: "data[].totalScans",   type: "integer", desc: "Scans recorded at this place, all time" },
      { name: "data[].scansInRange", type: "integer", desc: "Scans in the last 30 days" },
    ],
    codes: [
      { code: "200", desc: "Places returned" },
      { code: "401", desc: "Invalid or missing API key" },
    ],
    examples: {
      curl: `curl https://genxqr.com/v1/places \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const res = await fetch('https://genxqr.com/v1/places', {
  headers: { 'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\` }
})
const { data } = await res.json()`,
      python: `res = requests.get(
    'https://genxqr.com/v1/places',
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)
places = res.json()['data']`,
    },
    responseExample: `{
  "success": true,
  "data": [
    {
      "id": "clzzzzzzzzzzzzzzzz",
      "name": "Millennium City Centre Metro",
      "code": "DEL-MCC-01",
      "address": "Exit 2",
      "city": "Gurugram",
      "lat": 28.4595,
      "lng": 77.0727,
      "codeCount": 2,
      "totalScans": 1840,
      "scansInRange": 312
    }
  ]
}`,
  },
]

const WEBHOOK_ENDPOINTS: Endpoint[] = [
  {
    id: "ep-wh-list",
    method: "GET",
    path: "/v1/webhooks",
    summary: "List Webhooks",
    description: "Returns every webhook on your account, newest first — including ones created in the dashboard. Secrets are not included; use Get Webhook for that.",
    responseFields: [
      { name: "data[].id",            type: "string",   desc: "Webhook ID" },
      { name: "data[].name",          type: "string",   desc: "Display name" },
      { name: "data[].url",           type: "string",   desc: "Endpoint that receives deliveries" },
      { name: "data[].events",        type: "string[]", desc: "Subscribed events" },
      { name: "data[].isActive",      type: "boolean",  desc: "Whether deliveries are sent" },
      { name: "data[].createdAt",     type: "string",   desc: "ISO 8601 creation time" },
      { name: "data[].deliveryCount", type: "integer",  desc: "Delivery attempts recorded" },
    ],
    codes: [
      { code: "200", desc: "Webhooks returned" },
      { code: "401", desc: "Invalid or missing API key" },
    ],
    examples: {
      curl: `curl https://genxqr.com/v1/webhooks \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const res = await fetch('https://genxqr.com/v1/webhooks', {
  headers: { 'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\` }
})
const { data } = await res.json()`,
      python: `res = requests.get(
    'https://genxqr.com/v1/webhooks',
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)
hooks = res.json()['data']`,
    },
    responseExample: `{
  "success": true,
  "data": [
    {
      "id": "clwwwwwwwwwwwwwwww",
      "name": "zapier — qr.scanned",
      "url": "https://hooks.example.com/genxqr",
      "events": ["qr.scanned"],
      "isActive": true,
      "createdAt": "2025-04-14T10:00:00.000Z",
      "deliveryCount": 12
    }
  ]
}`,
  },
  {
    id: "ep-wh-create",
    method: "POST",
    path: "/v1/webhooks",
    summary: "Subscribe",
    description: "Creates a webhook for one event. This is the REST-hook subscribe call used by Zapier, Make and n8n: call it once per event you need. The response includes the signing secret for verifying deliveries; Get Webhook returns it again later.",
    bodyParams: [
      { name: "url",    type: "string", required: true, desc: "HTTPS endpoint to deliver to. Private, loopback and link-local addresses are refused" },
      { name: "event",  type: "string", required: true, desc: "One event name from List Events (e.g. qr.scanned)" },
      { name: "name",   type: "string",                 desc: "Display name, max 64 characters. Default: \"<source> — <event>\"" },
      { name: "source", type: "string",                 desc: "Optional label: zapier, make or n8n" },
    ],
    responseFields: [
      { name: "id",     type: "string", desc: "Webhook ID — keep it to unsubscribe" },
      { name: "secret", type: "string", desc: "HMAC signing secret for X-GenXQR-Signature" },
      { name: "…",      type: "",       desc: "Plus every field from List Webhooks" },
    ],
    codes: [
      { code: "201", desc: "Webhook created" },
      { code: "400", desc: "URL not allowed (not HTTPS, or a private address), or the 20-webhook limit is reached" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "422", desc: "Missing url, not a URL, or an unknown event" },
    ],
    examples: {
      curl: `curl -X POST https://genxqr.com/v1/webhooks \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "url": "https://hooks.example.com/genxqr", "event": "qr.scanned" }'`,
      node: `const res = await fetch('https://genxqr.com/v1/webhooks', {
  method: 'POST',
  headers: {
    'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ url: 'https://hooks.example.com/genxqr', event: 'qr.scanned' })
})
const { data } = await res.json()   // data.secret — store it`,
      python: `res = requests.post(
    'https://genxqr.com/v1/webhooks',
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"},
    json={'url': 'https://hooks.example.com/genxqr', 'event': 'qr.scanned'}
)
hook = res.json()['data']   # hook['secret'] — store it`,
    },
    responseExample: `{
  "success": true,
  "data": {
    "id": "clwwwwwwwwwwwwwwww",
    "name": "integration — qr.scanned",
    "url": "https://hooks.example.com/genxqr",
    "events": ["qr.scanned"],
    "isActive": true,
    "createdAt": "2025-04-14T10:00:00.000Z",
    "deliveryCount": 0,
    "secret": "3f9c…"
  }
}`,
  },
  {
    id: "ep-wh-get",
    method: "GET",
    path: "/v1/webhooks/:id",
    summary: "Get Webhook",
    description: "Returns one webhook including its signing secret and source. Anyone holding your API key can read secrets this way, which is one more reason to keep keys server-side.",
    responseFields: [
      { name: "secret", type: "string",      desc: "HMAC signing secret" },
      { name: "source", type: "string|null", desc: "zapier, make, n8n, or null for dashboard webhooks" },
      { name: "…",      type: "",            desc: "Plus every field from List Webhooks" },
    ],
    codes: [
      { code: "200", desc: "Webhook returned" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "404", desc: "Webhook not found or belongs to another account" },
    ],
    examples: {
      curl: `curl https://genxqr.com/v1/webhooks/clwwwwwwwwwwwwwwww \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const res = await fetch(\`https://genxqr.com/v1/webhooks/\${hookId}\`, {
  headers: { 'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\` }
})
const { data } = await res.json()`,
      python: `res = requests.get(
    f'https://genxqr.com/v1/webhooks/{hook_id}',
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)`,
    },
    responseExample: `{
  "success": true,
  "data": {
    "id": "clwwwwwwwwwwwwwwww",
    "name": "n8n — qr.created",
    "url": "https://n8n.example.com/webhook/abc",
    "events": ["qr.created"],
    "isActive": true,
    "createdAt": "2025-04-14T10:00:00.000Z",
    "deliveryCount": 3,
    "secret": "3f9c…",
    "source": "n8n"
  }
}`,
  },
  {
    id: "ep-wh-delete",
    method: "DELETE",
    path: "/v1/webhooks/:id",
    summary: "Unsubscribe",
    description: "Deletes a webhook and its delivery history. Integrations call this when a Zap, scenario or workflow is turned off.",
    responseFields: [
      { name: "(none)", type: "", desc: "Success returns 204 No Content with an empty body" },
    ],
    codes: [
      { code: "204", desc: "Webhook deleted" },
      { code: "401", desc: "Invalid or missing API key" },
      { code: "404", desc: "Webhook not found or belongs to another account" },
    ],
    examples: {
      curl: `curl -X DELETE https://genxqr.com/v1/webhooks/clwwwwwwwwwwwwwwww \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `await fetch(\`https://genxqr.com/v1/webhooks/\${hookId}\`, {
  method: 'DELETE',
  headers: { 'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\` }
})   // 204 — no body`,
      python: `requests.delete(
    f'https://genxqr.com/v1/webhooks/{hook_id}',
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
)   # 204 — no body`,
    },
    responseExample: `HTTP/1.1 204 No Content`,
  },
  {
    id: "ep-events",
    method: "GET",
    path: "/v1/events",
    summary: "List Events",
    description: "Returns the event names a webhook can subscribe to, for building an event picker. Requires an API key like every /v1 endpoint.",
    responseFields: [
      { name: "data", type: "string[]", desc: "Event names" },
    ],
    codes: [
      { code: "200", desc: "Events returned" },
      { code: "401", desc: "Invalid or missing API key" },
    ],
    examples: {
      curl: `curl https://genxqr.com/v1/events \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
      node: `const res = await fetch('https://genxqr.com/v1/events', {
  headers: { 'Authorization': \`Bearer \${process.env.GenXQR_API_KEY}\` }
})
const { data } = await res.json()`,
      python: `events = requests.get(
    'https://genxqr.com/v1/events',
    headers={'Authorization': f"Bearer {os.environ['GenXQR_API_KEY']}"}
).json()['data']`,
    },
    responseExample: `{
  "success": true,
  "data": [
    "qr.created", "qr.updated", "qr.deleted", "qr.scanned", "form.submitted",
    "subscription.activated", "subscription.cancelled", "test"
  ]
}`,
  },
]

const ANALYTICS_IDS = ["ep-analytics", "ep-scans", "ep-places"]

// ─── Small components ─────────────────────────────────────────────────────────

function CopyButton({ text, className }: { text: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
      className={cn("flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors", className)}
    >
      {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
      {copied ? "Copied" : "Copy"}
    </button>
  )
}

function MethodBadge({ method }: { method: string }) {
  return (
    <span className={cn("inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-bold font-mono", METHOD_COLOR[method])}>
      {method}
    </span>
  )
}

function FieldTable({ fields, title }: { fields: Field[]; title: string }) {
  return (
    <div className="mb-6">
      <h4 className="text-xs font-semibold text-ink-faint uppercase tracking-wider mb-3">{title}</h4>
      <div className="min-w-0 border border-line rounded-xl overflow-x-auto">
        <table className="w-full min-w-[380px] text-xs">
          <thead>
            <tr className="border-b border-line bg-paper-pure">
              <th className="text-left px-4 py-2.5 text-ink-faint font-medium w-36">Name</th>
              <th className="text-left px-4 py-2.5 text-ink-faint font-medium w-24">Type</th>
              <th className="text-left px-4 py-2.5 text-ink-faint font-medium">Description</th>
            </tr>
          </thead>
          <tbody>
            {fields.map((f, i) => (
              <tr key={f.name} className={cn("border-b border-line/60 last:border-0", i % 2 === 0 ? "bg-transparent" : "bg-ink/[0.02]")}>
                <td className="px-4 py-2.5 font-mono text-accent align-top">
                  {f.name}
                  {f.required && <span className="ml-1 text-red-600 dark:text-red-400">*</span>}
                </td>
                <td className="px-4 py-2.5 font-mono text-ink-faint align-top">{f.type}</td>
                <td className="px-4 py-2.5 text-ink-soft align-top leading-relaxed">{f.desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fields.some((f) => f.required) && (
        <p className="text-ink-faint text-xs mt-1.5"><span className="text-red-600 dark:text-red-400">*</span> Required</p>
      )}
    </div>
  )
}

function CodeBlock({ code, lang = "bash" }: { code: string; lang?: string }) {
  // Simple token colouring for common patterns
  return (
    <div className="relative group min-w-0">
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800/60">
          <span className="text-zinc-600 text-xs font-mono">{lang}</span>
          <CopyButton text={code} />
        </div>
        <pre className="p-4 overflow-x-auto text-xs leading-relaxed text-zinc-300 font-mono">{code}</pre>
      </div>
    </div>
  )
}

function LangToggle({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const LANGS: { id: Lang; label: string }[] = [
    { id: "curl",   label: "curl" },
    { id: "node",   label: "Node.js" },
    { id: "python", label: "Python" },
  ]
  return (
    <div className="flex gap-1 p-1 rounded-lg bg-paper-pure border border-line w-fit">
      {LANGS.map((l) => (
        <button
          key={l.id}
          onClick={() => setLang(l.id)}
          className={cn(
            "px-3 py-1 rounded-md text-xs font-medium transition-colors",
            lang === l.id ? "bg-ink text-paper" : "text-ink-faint hover:text-ink"
          )}
        >
          {l.label}
        </button>
      ))}
    </div>
  )
}

// ─── Endpoint section ─────────────────────────────────────────────────────────

function EndpointSection({ ep, lang }: { ep: Endpoint; lang: Lang }) {
  return (
    <section id={ep.id} className="scroll-mt-32 mb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <MethodBadge method={ep.method} />
        <code className="min-w-0 break-all text-ink text-sm font-mono bg-paper-pure border border-line px-3 py-1 rounded-lg">
          {ep.path}
        </code>
      </div>
      <h3 className="text-ink font-display font-bold text-xl mb-2">{ep.summary}</h3>
      <p className="text-ink-soft text-sm leading-relaxed mb-6">{ep.description}</p>

      {/* Request */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          {ep.queryParams && <FieldTable fields={ep.queryParams} title="Query Parameters" />}
          {ep.bodyParams && <FieldTable fields={ep.bodyParams} title="Request Body" />}
          <FieldTable fields={ep.responseFields} title="Response Fields" />

          <div>
            <h4 className="text-xs font-semibold text-ink-faint uppercase tracking-wider mb-3">Status Codes</h4>
            <div className="space-y-2">
              {ep.codes.map((c) => (
                <div key={c.code} className="flex items-center gap-3 text-xs">
                  <span className={cn(
                    "font-mono font-bold w-10 shrink-0",
                    c.code.startsWith("2") ? "text-emerald-600 dark:text-emerald-400"
                      : c.code.startsWith("4") ? "text-amber-600 dark:text-amber-400"
                      : "text-red-600 dark:text-red-400"
                  )}>{c.code}</span>
                  <span className="text-ink-faint">{c.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <CodeBlock code={ep.examples[lang]} lang={lang === "curl" ? "bash" : lang} />
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800/60">
              <span className="text-zinc-600 text-xs font-mono">Response</span>
              <CopyButton text={ep.responseExample} />
            </div>
            <pre className="p-4 overflow-x-auto text-xs leading-relaxed text-emerald-300/80 font-mono">{ep.responseExample}</pre>
          </div>
        </div>
      </div>

      <div className="mt-8 border-t border-line" />
    </section>
  )
}

// ─── Error codes ──────────────────────────────────────────────────────────────

const ERROR_CODES = [
  { code: "400", title: "Bad Request",           desc: "The request is valid but can't be applied — for example an expiry date beyond your current subscription period, or an unusable webhook URL." },
  { code: "401", title: "Unauthorized",          desc: "Missing, invalid, revoked or expired API key. Ensure your Authorization header is set correctly." },
  { code: "403", title: "Forbidden",             desc: "Your current plan doesn't include API access or this feature, or you've reached a plan limit such as your QR code allowance. Upgrade to continue." },
  { code: "404", title: "Not Found",             desc: "The requested resource doesn't exist or belongs to another account." },
  { code: "422", title: "Unprocessable Entity",  desc: "The request body or query parameters failed validation. The response includes a details object listing each invalid field." },
  { code: "429", title: "Too Many Requests",     desc: "You exceeded the per-minute rate limit (the response includes a Retry-After header) or your plan's monthly API call quota." },
  { code: "500", title: "Internal Server Error", desc: "An unexpected error occurred on our side. These are logged. Please retry after a moment." },
]

// ─── Webhook events ───────────────────────────────────────────────────────────

const WEBHOOK_EVENTS = [
  {
    event: "qr.scanned",
    desc: "Fired for every recorded scan, including repeat scans from the same device (isUnique tells them apart). Scans that are turned away (code switched off, expired, or over a scan limit) are not recorded and fire nothing. data.id is the scan's own id — the same fields as List Scans, plus the code's name and slug. The scanner's IP address is never sent. name and slug repeat qrName and qrSlug for older integrations.",
    payload: `{
  "event": "qr.scanned",
  "timestamp": "2025-04-14T10:30:01.000Z",
  "data": {
    "id": "clyyyyyyyyyyyyyyyy",
    "qrId": "clxxxxxxxxxxxxxxxx",
    "qrName": "Restaurant Menu",
    "qrSlug": "aB3dE5fG",
    "name": "Restaurant Menu",
    "slug": "aB3dE5fG",
    "scannedAt": "2025-04-14T10:30:00.000Z",
    "country": "India",
    "countryCode": "IN",
    "city": "Mumbai",
    "region": "Maharashtra",
    "deviceType": "MOBILE",
    "os": "Android",
    "browser": "Chrome",
    "referrer": null,
    "isUnique": true,
    "placeId": "clzzzzzzzzzzzzzzzz",
    "placeName": "Millennium City Centre Metro",
    "placeCode": "DEL-MCC-01"
  }
}`,
  },
  {
    event: "qr.created",
    desc: "Fired when a new QR code is created — in the dashboard (including duplicates and each code from a bulk upload) or via the API. data.qr is the full QR code object.",
    payload: `{
  "event": "qr.created",
  "timestamp": "2025-04-14T10:00:00.000Z",
  "data": {
    "qr": {
      "id": "clxxxxxxxxxxxxxxxx",
      "name": "Product Launch",
      "type": "URL",
      "slug": "xY7zW9qR",
      "isActive": true,
      "createdAt": "2025-04-14T10:00:00.000Z"
    }
  }
}`,
  },
  {
    event: "qr.updated",
    desc: "Fired when a QR code's content, design or settings are edited, or when it is switched on or off. data.qr is the full updated QR code object.",
    payload: `{
  "event": "qr.updated",
  "timestamp": "2025-04-14T11:00:00.000Z",
  "data": {
    "qr": {
      "id": "clxxxxxxxxxxxxxxxx",
      "name": "Product Launch",
      "updatedAt": "2025-04-14T11:00:00.000Z"
    }
  }
}`,
  },
  {
    event: "qr.deleted",
    desc: "Fired when a QR code is permanently deleted.",
    payload: `{
  "event": "qr.deleted",
  "timestamp": "2025-04-14T12:00:00.000Z",
  "data": {
    "qrId": "clxxxxxxxxxxxxxxxx",
    "name": "Product Launch"
  }
}`,
  },
  {
    event: "subscription.activated",
    desc: "Fired when a payment activates or renews your plan.",
    payload: `{
  "event": "subscription.activated",
  "timestamp": "2025-04-14T12:00:00.000Z",
  "data": { "planName": "PRO", "billingCycle": "monthly" }
}`,
  },
  {
    event: "subscription.cancelled",
    desc: "Fired when you cancel your plan. It stays active until the end of the current period.",
    payload: `{
  "event": "subscription.cancelled",
  "timestamp": "2025-04-14T12:00:00.000Z",
  "data": { "cancelAtPeriodEnd": true }
}`,
  },
  {
    event: "test",
    desc: "Sent when you press Test on a webhook in the dashboard, whatever events it subscribes to. Delivered once, never retried.",
    payload: `{
  "event": "test",
  "timestamp": "2025-04-14T12:00:00.000Z",
  "data": {
    "message": "This is a test event from GenXQR",
    "webhookId": "clzzzzzzzzzzzzzzzz"
  }
}`,
  },
]

// ─── Content sections ─────────────────────────────────────────────────────────

function IntroSection() {
  return (
    <section id="introduction" className="scroll-mt-32 mb-16">
      <h2 className="text-ink font-display font-bold text-2xl mb-4">Introduction</h2>
      <p className="text-ink-soft text-sm leading-relaxed mb-4">
        The GenXQR REST API lets you create, manage, and analyse QR codes programmatically. Integrate QR code generation into your product, automate workflows, and pull scan analytics — all from your server.
      </p>
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        {[
          { icon: <Shield size={16} />, title: "API key auth", desc: "Simple Bearer token authentication — no OAuth dance." },
          { icon: <Zap size={16} />,    title: "REST + JSON",  desc: "Standard HTTP verbs, predictable JSON responses everywhere." },
          { icon: <Radio size={16} />,  title: "Webhooks",     desc: "Push events to your server the instant something happens." },
        ].map((c) => (
          <div key={c.title} className="border border-line rounded-xl p-4 bg-paper-pure">
            <div className="text-accent mb-2">{c.icon}</div>
            <p className="text-ink text-xs font-semibold mb-1">{c.title}</p>
            <p className="text-ink-faint text-xs leading-relaxed">{c.desc}</p>
          </div>
        ))}
      </div>
      <div className="border border-zinc-800 rounded-xl overflow-hidden bg-zinc-950">
        <div className="bg-zinc-900/60 px-4 py-2.5 border-b border-zinc-800 flex items-center justify-between">
          <span className="text-zinc-500 text-xs font-mono">Base URL</span>
          <CopyButton text="https://genxqr.com/v1" />
        </div>
        <div className="p-4 font-mono text-sm">
          <span className="text-zinc-500">https://genxqr.com/</span><span className="text-violet-300">v1</span>
        </div>
      </div>
      <div className="mt-4 border-t border-line" />
    </section>
  )
}

function AuthSection() {
  return (
    <section id="authentication" className="scroll-mt-32 mb-16">
      <h2 className="text-ink font-display font-bold text-2xl mb-4">Authentication</h2>
      <p className="text-ink-soft text-sm leading-relaxed mb-4">
        All API requests require an API key passed in the <code className="text-accent bg-accent-soft px-1 rounded">Authorization</code> header using the Bearer scheme. Generate a key from{" "}
        <Link to="/app/api-keys" className="text-accent hover:text-accent-ink underline underline-offset-2">API Keys</Link> in your dashboard.
        API access requires the Pro plan or higher — keys return 403 if the account drops below Pro — and each account can hold up to 10 keys.
      </p>
      <CodeBlock lang="bash" code={`# Every request must include this header
curl https://genxqr.com/v1/qr \\
  -H "Authorization: Bearer gxqr_live_••••••••••••••••••••••••••••••••"`} />
      <div className="mt-4 p-4 border border-amber-500/20 bg-amber-500/10 rounded-xl">
        <div className="flex items-start gap-3">
          <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-amber-700 dark:text-amber-300 text-xs font-semibold mb-1">Keep your key secret</p>
            <p className="text-ink-soft text-xs leading-relaxed">
              API keys have no scopes: any key can read, create, change and delete every QR code and webhook in your account. Store them in environment variables (<code className="text-amber-700 dark:text-amber-300">GenXQR_API_KEY</code>), never in client-side code or source files.
              If a key is exposed, revoke it immediately from the dashboard and generate a replacement.
            </p>
          </div>
        </div>
      </div>
      <div className="mt-6 border-t border-line" />
    </section>
  )
}

function RateLimitsSection() {
  return (
    <section id="rate-limits" className="scroll-mt-32 mb-16">
      <h2 className="text-ink font-display font-bold text-2xl mb-4">Rate Limits</h2>
      <p className="text-ink-soft text-sm leading-relaxed mb-4">
        Rate limits are applied per account — every API key on the account shares the same budget. When you exceed the per-minute limit, the API responds with <code className="text-amber-700 dark:text-amber-300 bg-amber-500/10 px-1 rounded">HTTP 429</code> and a <code className="text-ink-soft bg-paper-pure border border-line px-1 rounded">Retry-After</code> header telling you how many seconds to wait.
      </p>
      <div className="border border-line rounded-xl overflow-hidden mb-4">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-line bg-paper-pure">
              <th className="text-left px-4 py-2.5 text-ink-faint font-medium">Limit</th>
              <th className="text-left px-4 py-2.5 text-ink-faint font-medium">Value</th>
              <th className="text-left px-4 py-2.5 text-ink-faint font-medium">Notes</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["Per-minute rate", "300 req / min",   "Per account, across all /v1 endpoints"],
              ["Monthly quota",   "10,000 (Pro) · 100,000 (Business) · no practical cap (Enterprise)", "Calls per calendar month (UTC); over-quota calls get 429 without Retry-After. Calls refused by the per-minute limit don't count"],
              ["Retry-After",     "Seconds to wait", "Included in per-minute 429 responses"],
            ].map(([label, val, note], i) => (
              <tr key={label} className={cn("border-b border-line/60 last:border-0", i % 2 === 1 ? "bg-ink/[0.02]" : "")}>
                <td className="px-4 py-2.5 text-ink">{label}</td>
                <td className="px-4 py-2.5 font-mono text-accent">{val}</td>
                <td className="px-4 py-2.5 text-ink-faint">{note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <CodeBlock lang="bash" code={`# Rate limit response
HTTP/1.1 429 Too Many Requests
Retry-After: 14
Content-Type: application/json

{
  "success": false,
  "error": "API rate limit exceeded (300 req/min). Slow down or contact support to raise your cap."
}`} />
      <div className="mt-6 border-t border-line" />
    </section>
  )
}

function ErrorsSection() {
  return (
    <section id="errors" className="scroll-mt-32 mb-16">
      <h2 className="text-ink font-display font-bold text-2xl mb-4">Error Codes</h2>
      <p className="text-ink-soft text-sm leading-relaxed mb-4">
        Errors always return a JSON body with <code className="text-accent bg-accent-soft px-1 rounded">success: false</code> and a human-readable <code className="text-accent bg-accent-soft px-1 rounded">error</code> field. Validation errors (422) additionally include a <code className="text-accent bg-accent-soft px-1 rounded">details</code> object mapping each invalid field to its messages.
      </p>
      <CodeBlock lang="json" code={`// Standard error response
{
  "success": false,
  "error": "Validation failed",
  "details": {
    "name": ["Required"],
    "type": ["Invalid enum value. Expected 'URL' | 'PDF' | …, received 'LINK'"]
  }
}`} />
      <div className="mt-4 border border-line rounded-xl overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-line bg-paper-pure">
              <th className="text-left px-4 py-2.5 text-ink-faint font-medium w-14">Code</th>
              <th className="text-left px-4 py-2.5 text-ink-faint font-medium w-44">Title</th>
              <th className="text-left px-4 py-2.5 text-ink-faint font-medium">Description</th>
            </tr>
          </thead>
          <tbody>
            {ERROR_CODES.map((e, i) => (
              <tr key={e.code} className={cn("border-b border-line/60 last:border-0", i % 2 === 1 ? "bg-ink/[0.02]" : "")}>
                <td className="px-4 py-3 font-mono font-bold text-amber-600 dark:text-amber-400 align-top">{e.code}</td>
                <td className="px-4 py-3 text-ink align-top">{e.title}</td>
                <td className="px-4 py-3 text-ink-faint leading-relaxed align-top">{e.desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-6 border-t border-line" />
    </section>
  )
}

function PaginationSection() {
  return (
    <section id="pagination" className="scroll-mt-32 mb-16">
      <h2 className="text-ink font-display font-bold text-2xl mb-4">Pagination</h2>
      <p className="text-ink-soft text-sm leading-relaxed mb-4">
        <code className="text-accent bg-accent-soft px-1 rounded">GET /v1/qr</code> uses page-based pagination. Pass <code className="text-accent bg-accent-soft px-1 rounded">page</code> and <code className="text-accent bg-accent-soft px-1 rounded">limit</code> (max 50) as query parameters; the response includes a <code className="text-accent bg-accent-soft px-1 rounded">pagination</code> object. List Scans uses <code className="text-accent bg-accent-soft px-1 rounded">limit</code> and <code className="text-accent bg-accent-soft px-1 rounded">since</code> instead.
      </p>
      <div className="grid sm:grid-cols-2 gap-4">
        <CodeBlock lang="bash" code={`# Request page 3, 50 items per page
curl "https://genxqr.com/v1/qr?page=3&limit=50" \\
  -H "Authorization: Bearer YOUR_API_KEY"`} />
        <CodeBlock lang="json" code={`// pagination object in the list response
"pagination": {
  "total": 142,
  "page": 3,
  "limit": 50,
  "totalPages": 3,
  "hasNext": false,
  "hasPrev": true
}`} />
      </div>
      <div className="mt-6 border-t border-line" />
    </section>
  )
}

// ─── Integrations (content: lib/integrations.ts) ──────────────────────────────

function IntegrationSteps({ steps }: { steps: string[] }) {
  return (
    <ol className="space-y-2 mb-4">
      {steps.map((text, i) => (
        <li key={i} className="flex gap-3 text-ink-soft text-sm leading-relaxed">
          <span className="w-6 h-6 rounded-full bg-accent-soft text-accent text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
          <span className="pt-0.5">{text}</span>
        </li>
      ))}
    </ol>
  )
}

function InviteButton({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2 mb-5 rounded-lg bg-accent hover:bg-accent-ink text-white text-sm font-semibold transition-colors">
      {label} <ExternalLink size={14} />
    </a>
  )
}

function IntegrationsSection() {
  return (
    <>
      <section id="integrations" className="scroll-mt-32 mb-16">
        <h2 className="text-ink font-display font-bold text-2xl mb-4">Integrations — Zapier, Make &amp; n8n</h2>
        <p className="text-ink-soft text-sm leading-relaxed mb-4">
          Connect GenXQR to thousands of apps without code. GenXQR has its own apps for Zapier and Make (added through an invite link while they are in beta), and works with n8n through its built-in Webhook and HTTP Request nodes. All three use the same API and webhooks documented on this page.
        </p>
        <p className="text-ink font-semibold text-sm mb-2">You need</p>
        <ul className="list-disc pl-5 space-y-1 text-ink-soft text-sm mb-6">
          {INTEGRATION_REQUIREMENTS.map((r) => <li key={r}>{r}</li>)}
        </ul>

        <div className="grid gap-4 md:grid-cols-2 mb-6">
          <div className="border border-line rounded-xl p-4">
            <p className="text-ink font-semibold text-sm mb-3">Triggers</p>
            <ul className="space-y-2">
              {INTEGRATION_TRIGGERS.map((t) => (
                <li key={t.event} className="text-ink-soft text-xs leading-relaxed">
                  <span className="text-ink font-medium">{t.zapier}</span> <span className="text-ink-faint">(Make: {t.make} · event <code className="text-accent">{t.event}</code>)</span> — {t.desc}
                </li>
              ))}
            </ul>
          </div>
          <div className="border border-line rounded-xl p-4">
            <p className="text-ink font-semibold text-sm mb-3">Actions (Zapier &amp; Make)</p>
            <ul className="space-y-2">
              {INTEGRATION_ACTIONS.map((a) => (
                <li key={a.name} className="text-ink-soft text-xs leading-relaxed"><span className="text-ink font-medium">{a.name}</span> — {a.desc}</li>
              ))}
            </ul>
          </div>
        </div>

        <p className="text-ink font-semibold text-sm mb-2">What a scan carries</p>
        <div className="border border-line rounded-xl overflow-hidden mb-6">
          <table className="w-full text-xs">
            <tbody>
              {SCAN_FIELDS.map((f) => (
                <tr key={f.field} className="border-b border-line last:border-0">
                  <td className="px-4 py-2 font-mono text-accent whitespace-nowrap align-top">{f.field}</td>
                  <td className="px-4 py-2 text-ink-soft">{f.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-ink font-semibold text-sm mb-2">Good to know</p>
        <ul className="list-disc pl-5 space-y-1 text-ink-soft text-sm">
          {INTEGRATION_NOTES.map((n) => <li key={n}>{n}</li>)}
        </ul>
        <div className="mt-6 border-t border-line" />
      </section>

      <section id="integrations-zapier" className="scroll-mt-32 mb-16">
        <h2 className="text-ink font-display font-bold text-2xl mb-4">Zapier</h2>
        <InviteButton href={ZAPIER_INVITE_URL} label="Add GenXQR to Zapier" />
        <IntegrationSteps steps={ZAPIER_STEPS} />
        <div className="mt-6 border-t border-line" />
      </section>

      <section id="integrations-make" className="scroll-mt-32 mb-16">
        <h2 className="text-ink font-display font-bold text-2xl mb-4">Make</h2>
        {MAKE_INVITE_URL && <InviteButton href={MAKE_INVITE_URL} label="Add GenXQR to Make" />}
        <IntegrationSteps steps={MAKE_STEPS} />
        <div className="mt-6 border-t border-line" />
      </section>

      <section id="integrations-n8n" className="scroll-mt-32 mb-16">
        <h2 className="text-ink font-display font-bold text-2xl mb-4">n8n</h2>
        <p className="text-ink-soft text-sm leading-relaxed mb-4">
          No GenXQR node to install — n8n&apos;s built-in nodes do it. Webhook payloads are described under{" "}
          <a href="#webhooks-events" className="text-accent hover:text-accent-ink underline underline-offset-2">Events &amp; Payloads</a>, the endpoints under QR Codes and Analytics below.
        </p>
        <IntegrationSteps steps={N8N_STEPS} />
        <div className="mt-6 border-t border-line" />
      </section>

      <section id="integrations-mcp" className="scroll-mt-32 mb-16">
        <h2 className="text-ink font-display font-bold text-2xl mb-4">AI assistants (MCP)</h2>
        <p className="text-ink-soft text-sm leading-relaxed mb-4">
          GenXQR is an MCP server (Model Context Protocol), so AI assistants such as Claude, Cursor and other MCP clients can manage your codes in plain language — &ldquo;make a QR code for our Diwali menu and put it in the Diwali folder&rdquo;, &ldquo;which of my codes got the most scans this week?&rdquo;.
          It needs API access (Pro plan or higher) and counts against the same rate limit and monthly quota as the rest of this API.
          Apps that sign in (claude.ai, ChatGPT) need no API key; the others use one.
          New to this? <Link to="/ai-assistants" className="text-accent hover:text-accent-ink underline underline-offset-2">Using GenXQR from an AI assistant</Link> has step-by-step setup and example requests.
        </p>
        <h3 className="text-ink font-semibold text-sm mb-2">Server URL</h3>
        <CodeBlock lang="url" code={MCP_URL} />

        <h3 className="text-ink font-semibold text-sm mt-6 mb-2">claude.ai and Claude Desktop — sign in, no key</h3>
        <IntegrationSteps steps={CLAUDE_MCP_STEPS} />

        <h3 id="integrations-mcp-chatgpt" className="scroll-mt-32 text-ink font-semibold text-sm mt-6 mb-2">ChatGPT on the web — sign in, no key</h3>
        <IntegrationSteps steps={CHATGPT_WEB_STEPS} />

        <h3 className="text-ink font-semibold text-sm mt-6 mb-2">ChatGPT desktop app — sign in, no key</h3>
        <p className="text-ink-soft text-sm leading-relaxed mb-3">The desktop app keeps its own list of servers, so add GenXQR here even if you already added it on the website.</p>
        <IntegrationSteps steps={CHATGPT_DESKTOP_STEPS} />
        <p className="text-ink-soft text-sm leading-relaxed mb-2">
          Or quit the app, add these lines to the end of <code className="text-accent bg-accent-soft px-1 rounded">~/.codex/config.toml</code> (on Windows, <code className="text-accent bg-accent-soft px-1 rounded">%USERPROFILE%\.codex\config.toml</code>), then open it and continue from step 4:
        </p>
        <CodeBlock lang="toml" code={`[mcp_servers.genxqr]\nurl = "${MCP_URL}"`} />

        <h3 id="integrations-mcp-chatgpt-help" className="scroll-mt-32 text-ink font-semibold text-sm mt-6 mb-2">ChatGPT can&apos;t find GenXQR?</h3>
        <ul className="list-disc pl-5 space-y-1 text-ink-soft text-sm mb-3">
          {CHATGPT_MCP_FIXES.map((f) => (
            <li key={f.problem} className="leading-relaxed"><span className="text-ink font-medium">{f.problem}:</span> {f.fix}</li>
          ))}
        </ul>
        <p className="text-ink-soft text-sm leading-relaxed mb-6">
          OpenAI changes these screens from time to time. If yours look different, see its guides for the <a href="https://developers.openai.com/plugins/deploy/connect-chatgpt" target="_blank" rel="noopener noreferrer" className="text-accent hover:text-accent-ink underline underline-offset-2">website</a> and the <a href="https://developers.openai.com/codex/mcp" target="_blank" rel="noopener noreferrer" className="text-accent hover:text-accent-ink underline underline-offset-2">desktop app</a>.
        </p>

        <h3 className="text-ink font-semibold text-sm mb-2">Disconnect an app</h3>
        <p className="text-ink-soft text-sm leading-relaxed mb-6">Use API Keys → Connected AI apps in the GenXQR dashboard, or remove GenXQR in the app itself.</p>

        <h3 className="text-ink font-semibold text-sm mb-2">Clients that take a server URL and a header — with an API key</h3>
        <CodeBlock lang="bash" code={`https://genxqr.com/v1/mcp\n# Header: Authorization: Bearer gxqr_live_...`} />
        <h3 className="text-ink font-semibold text-sm mt-6 mb-2">Claude Code</h3>
        <CodeBlock lang="bash" code={`claude mcp add --transport http genxqr https://genxqr.com/v1/mcp \\\n  --header "Authorization: Bearer gxqr_live_..."`} />
        <h3 className="text-ink font-semibold text-sm mt-6 mb-2">Cursor and other clients with remote MCP (mcp.json)</h3>
        <CodeBlock lang="json" code={`{
  "mcpServers": {
    "genxqr": {
      "url": "https://genxqr.com/v1/mcp",
      "headers": { "Authorization": "Bearer gxqr_live_..." }
    }
  }
}`} />
        <h3 className="text-ink font-semibold text-sm mt-6 mb-2">Claude Desktop with an API key instead (through the mcp-remote bridge)</h3>
        <CodeBlock lang="json" code={`{
  "mcpServers": {
    "genxqr": {
      "command": "npx",
      "args": ["mcp-remote", "https://genxqr.com/v1/mcp", "--header", "Authorization:\${GENXQR_AUTH}"],
      "env": { "GENXQR_AUTH": "Bearer gxqr_live_..." }
    }
  }
}`} />
        <h3 className="text-ink font-semibold text-sm mt-6 mb-2">Tools</h3>
        <div className="border border-line rounded-xl overflow-hidden mb-4">
          <table className="w-full text-xs">
            <tbody>
              {[
                ["list_qr_codes", "Your codes, newest first; filter by search, type, folder or place"],
                ["get_qr_code", "One code with its content, design, settings and scan URL"],
                ["create_qr_code", "A new dynamic code of any type (content as in Content Schemas)"],
                ["update_qr_code", "Change a code's name, content, tags, folder or place — the print keeps working"],
                ["set_qr_code_active", "Switch a code on or off"],
                ["delete_qr_code", "Delete a code permanently (marked as destructive, so assistants can ask you first)"],
                ["get_qr_analytics", "Scans over the last 1–90 days by day, country, city, device, OS and browser"],
                ["list_places", "Your places, for placeId"],
                ["list_folders", "Your folders, for folderId"],
              ].map(([name, desc]) => (
                <tr key={name} className="border-b border-line last:border-0">
                  <td className="px-4 py-2 font-mono text-accent whitespace-nowrap align-top">{name}</td>
                  <td className="px-4 py-2 text-ink-soft">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-ink-soft text-sm leading-relaxed">
          Changes made through MCP send the same webhooks as the dashboard and appear in your activity log. Use a separate API key for each assistant, so you can revoke one on its own.
          Sign-in uses OAuth 2.1 with PKCE and dynamic client registration (discovery at <code className="text-accent">/.well-known/oauth-authorization-server</code>); access tokens last an hour and refresh for up to 30 days.
        </p>
        <div className="mt-6 border-t border-line" />
      </section>
    </>
  )
}

function WebhooksSection() {
  return (
    <>
      <section id="webhooks-overview" className="scroll-mt-32 mb-16">
        <h2 className="text-ink font-display font-bold text-2xl mb-4">Webhooks — Overview</h2>
        <p className="text-ink-soft text-sm leading-relaxed mb-4">
          Webhooks let GenXQR push HTTP notifications to your server in real time when events occur in your account. Instead of polling the API, your server receives a POST request the moment something happens.
        </p>
        <p className="text-ink-soft text-sm leading-relaxed mb-4">
          Create and manage webhooks from the{" "}
          <Link to="/app/webhooks" className="text-accent hover:text-accent-ink underline underline-offset-2">Webhooks</Link>{" "}
          page in your dashboard. Each webhook has its own HMAC secret used to verify requests.
        </p>
        <p className="text-ink-soft text-sm leading-relaxed mb-4">
          Webhooks require the Pro plan or higher, and each account can have up to 20. If the account moves below Pro, deliveries stop; the webhooks stay saved and resume when the plan does. URLs must use HTTPS and a public address. A delivery counts as successful on any 2xx response within 10 seconds; redirects are not followed and count as failures. Failed deliveries are retried up to 5 attempts in total, roughly 30 seconds, 2 minutes, 8 minutes and 32 minutes apart (retries are picked up once a minute). Each retry is signed afresh and carries a new timestamp. In a team workspace, changes made by members raise events on the workspace owner's webhooks. Integrations can manage webhooks over the API with the endpoints below.
        </p>
        <div className="border border-zinc-800 rounded-xl p-4 bg-zinc-950 font-mono text-xs space-y-1.5 mb-4">
          <p><span className="text-violet-300">POST</span> <span className="text-zinc-300">https://your-server.com/webhook</span></p>
          <p><span className="text-zinc-500">Content-Type:</span> <span className="text-zinc-300">application/json</span></p>
          <p><span className="text-zinc-500">X-GenXQR-Signature:</span> <span className="text-zinc-300">sha256=&lt;HMAC-SHA256&gt;</span></p>
          <p><span className="text-zinc-500">X-GenXQR-Event:</span> <span className="text-zinc-300">qr.scanned</span></p>
          <p><span className="text-zinc-500">X-GenXQR-Attempt:</span> <span className="text-zinc-300">1</span></p>
          <p><span className="text-zinc-500">User-Agent:</span> <span className="text-zinc-300">GenXQR-Webhooks/1.0</span></p>
        </div>
        <div className="mt-4 border-t border-line" />
      </section>

      <section id="webhooks-events" className="scroll-mt-32 mb-16">
        <h2 className="text-ink font-display font-bold text-2xl mb-4">Events & Payloads</h2>
        <p className="text-ink-soft text-sm leading-relaxed mb-6">
          Subscribe to any combination of the events below when creating a webhook. Every delivery uses the same envelope: <code className="text-accent bg-accent-soft px-1 rounded">{"{ event, timestamp, data }"}</code>.
        </p>
        <div className="space-y-5">
          {WEBHOOK_EVENTS.map((ev) => (
            <div key={ev.event} className="border border-line rounded-xl overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3 bg-paper-pure border-b border-line">
                <code className="text-accent text-sm font-mono font-semibold">{ev.event}</code>
              </div>
              <div className="p-4">
                <p className="text-ink-soft text-xs leading-relaxed mb-3">{ev.desc}</p>
                <CodeBlock lang="json" code={ev.payload} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6 border-t border-line" />
      </section>

      <section id="webhooks-verify" className="scroll-mt-32 mb-16">
        <h2 className="text-ink font-display font-bold text-2xl mb-4">Signature Verification</h2>
        <p className="text-ink-soft text-sm leading-relaxed mb-4">
          Every webhook request includes an <code className="text-accent bg-accent-soft px-1 rounded">X-GenXQR-Signature</code> header containing <code className="text-accent bg-accent-soft px-1 rounded">sha256=&lt;HMAC&gt;</code>. The HMAC is computed from the raw request body using your webhook secret. Always verify this before processing the payload.
        </p>
        <div className="p-4 border border-amber-500/20 bg-amber-500/10 rounded-xl mb-5">
          <div className="flex items-start gap-3">
            <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
            <p className="text-ink-soft text-xs leading-relaxed">
              Use <strong className="text-amber-700 dark:text-amber-300">timing-safe comparison</strong> when checking the signature.
              Standard string equality (<code className="text-red-600 dark:text-red-400">===</code>) is vulnerable to timing attacks.
              Use <code className="text-amber-700 dark:text-amber-300">crypto.timingSafeEqual</code> in Node.js or <code className="text-amber-700 dark:text-amber-300">hmac.compare_digest</code> in Python.
            </p>
          </div>
        </div>
        <div className="space-y-4">
          <CodeBlock lang="javascript" code={`// Node.js — Express
const crypto = require('crypto')

app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const sig      = req.headers['x-genxqr-signature'] ?? ''  // Node lower-cases header names
  const body     = req.body   // raw Buffer — do NOT parse before verifying
  const secret   = process.env.GenXQR_WEBHOOK_SECRET

  const expected = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex')

  if (sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return res.status(401).send('Invalid signature')
  }

  const event = JSON.parse(body)
  console.log('Received:', event.event)

  // Acknowledge immediately, process asynchronously
  res.sendStatus(200)
  processEvent(event)
})`} />
          <CodeBlock lang="python" code={`# Python — FastAPI
import hmac, hashlib, json, os
from fastapi import BackgroundTasks, Request, HTTPException

@app.post("/webhook")
async def handle_webhook(request: Request, background_tasks: BackgroundTasks):
    body   = await request.body()
    sig    = request.headers.get("x-genxqr-signature", "")
    secret = os.environ["GenXQR_WEBHOOK_SECRET"].encode()

    expected = "sha256=" + hmac.new(secret, body, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(sig, expected):
        raise HTTPException(status_code=401, detail="Invalid signature")

    event = json.loads(body)
    print("Received:", event["event"])

    # Return 200 immediately, queue heavy processing
    background_tasks.add_task(process_event, event)
    return {"ok": True}`} />
        </div>
      </section>
    </>
  )
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

function Sidebar({ activeSection, onNav }: { activeSection: string; onNav: (id: string) => void }) {
  const ENDPOINT_ICONS: Record<string, React.ReactNode> = {
    "ep-list":      <List size={12} />,
    "ep-create":    <Plus size={12} />,
    "ep-get":       <Eye size={12} />,
    "ep-update":    <Pencil size={12} />,
    "ep-toggle":    <Power size={12} />,
    "ep-delete":    <Trash2 size={12} />,
    "ep-analytics": <BarChart2 size={12} />,
    "ep-scans":     <ScanLine size={12} />,
    "ep-places":    <MapPin size={12} />,
    "ep-wh-list":   <List size={12} />,
    "ep-wh-create": <Plus size={12} />,
    "ep-wh-get":    <Eye size={12} />,
    "ep-wh-delete": <Trash2 size={12} />,
    "ep-events":    <Radio size={12} />,
  }

  return (
    <nav className="space-y-6">
      {NAV.map((section) => (
        <div key={section.group}>
          <div className="flex items-center gap-1.5 text-ink-faint text-[11px] font-semibold uppercase tracking-wider mb-2">
            {section.icon}
            {section.group}
          </div>
          <ul className="space-y-0.5">
            {section.items.map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => {
                    onNav(item.id)
                    document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }}
                  className={cn(
                    "w-full text-left flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-colors",
                    activeSection === item.id
                      ? "bg-accent-soft text-accent border border-accent/20"
                      : "text-ink-faint hover:text-ink hover:bg-ink/5"
                  )}
                >
                  {ENDPOINT_ICONS[item.id] && (
                    <span className="text-ink-faint/70">{ENDPOINT_ICONS[item.id]}</span>
                  )}
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function APIDocsPage() {
  const [lang, setLang] = useState<Lang>("curl")
  const [activeSection, setActiveSection] = useState("introduction")
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)

  // Track active section via scroll
  useEffect(() => {
    const allIds = NAV.flatMap((s) => s.items.map((i) => i.id))
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveSection(entry.target.id)
        })
      },
      { rootMargin: "-20% 0px -70% 0px" }
    )
    allIds.forEach((id) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [])

  const handleNav = (id: string) => {
    setActiveSection(id)
    setMobileSidebarOpen(false)
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SEOMeta
        title="API Reference — REST API, Webhooks & MCP Server"
        description="Full REST API reference for GenXQR. Create and manage QR codes, fetch analytics, and receive webhook events programmatically."
        url="/api-docs"
      />

      {/* ── Top bar ── */}
      <div className="sticky top-16 z-40 border-b border-line bg-paper/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              className="lg:hidden shrink-0 text-ink-faint hover:text-ink transition-colors"
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            >
              {mobileSidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden sm:inline text-ink-faint">API Reference</span>
              <ChevronRight size={14} className="hidden sm:inline shrink-0 text-ink-faint/50" />
              <span className="truncate text-ink capitalize">{activeSection.replace("ep-", "").replace("-", " ")}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <LangToggle lang={lang} setLang={setLang} />
            <Link
              to="/app/api-keys"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-accent hover:bg-accent-ink text-white text-xs font-semibold transition-colors"
            >
              <Key size={13} />
              Get API Key
            </Link>
          </div>
        </div>
      </div>

      {/* ── Mobile sidebar overlay ── */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileSidebarOpen(false)} />
          <div className="absolute left-0 top-[7.5rem] bottom-0 w-64 bg-paper-pure border-r border-line overflow-y-auto p-5">
            <Sidebar activeSection={activeSection} onNav={handleNav} />
          </div>
        </div>
      )}

      {/* ── Main layout ── */}
      <div className="max-w-7xl mx-auto flex">

        {/* Left sidebar — desktop */}
        <aside className="hidden lg:block w-60 shrink-0 sticky top-[7.5rem] self-start h-[calc(100vh-7.5rem)] overflow-y-auto border-r border-line/60 py-8 pr-4 pl-4">
          <Sidebar activeSection={activeSection} onNav={handleNav} />
        </aside>

        {/* Main content */}
        <main ref={contentRef} className="flex-1 min-w-0 px-6 lg:px-10 py-10 max-w-none">

          {/* Hero */}
          <div className="mb-14 pb-10 border-b border-line">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-soft border border-accent/20 text-accent text-xs font-medium mb-4">
              <Zap size={12} />
              REST API · v1
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-bold text-ink mb-3">
              GenXQR API Reference
            </h1>
            <p className="text-ink-soft text-base leading-relaxed max-w-2xl mb-6">
              A clean, predictable REST API to create, update, and manage QR codes and analytics from any language or platform.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/app/api-keys"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent hover:bg-accent-ink text-white text-sm font-semibold transition-colors"
              >
                <Key size={14} />
                Get your API key
              </Link>
              <Link
                to="/app/webhooks"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-line hover:border-ink/30 text-ink-soft hover:text-ink text-sm font-medium transition-colors"
              >
                <Radio size={14} />
                Set up webhooks
              </Link>
            </div>
          </div>

          {/* Content sections */}
          <IntroSection />
          <AuthSection />
          <RateLimitsSection />
          <ErrorsSection />
          <PaginationSection />
          <IntegrationsSection />

          <div className="mb-8">
            <h2 className="text-ink font-display font-bold text-2xl mb-1">QR Codes</h2>
            <p className="text-ink-faint text-sm mb-8">Create, read, update, and delete QR codes in your account.</p>
          </div>

          {ENDPOINTS.filter((ep) => !ANALYTICS_IDS.includes(ep.id)).map((ep) => (
            <EndpointSection key={ep.id} ep={ep} lang={lang} />
          ))}

          <div className="mb-8">
            <h2 className="text-ink font-display font-bold text-2xl mb-1">Analytics</h2>
            <p className="text-ink-faint text-sm mb-8">Retrieve scan analytics for your QR codes.</p>
          </div>

          {ENDPOINTS.filter((ep) => ANALYTICS_IDS.includes(ep.id)).map((ep) => (
            <EndpointSection key={ep.id} ep={ep} lang={lang} />
          ))}

          <WebhooksSection />

          <div className="mb-8">
            <h2 className="text-ink font-display font-bold text-2xl mb-1">Webhook Subscriptions</h2>
            <p className="text-ink-faint text-sm mb-8">Create and remove webhooks over the API — the REST-hook lifecycle used by Zapier, Make and n8n.</p>
          </div>

          {WEBHOOK_ENDPOINTS.map((ep) => (
            <EndpointSection key={ep.id} ep={ep} lang={lang} />
          ))}

          {/* Content types reference */}
          <section className="scroll-mt-32 mb-16">
            <h2 className="text-ink font-display font-bold text-2xl mb-4">Content Schemas</h2>
            <p className="text-ink-soft text-sm leading-relaxed mb-6">
              The <code className="text-accent bg-accent-soft px-1 rounded">content</code> field structure depends on the QR type. Below are examples for the most common types.
            </p>
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                { type: "URL", schema: `{ "data": { "url": "https://example.com" } }` },
                { type: "WIFI", schema: `{ "data": { "ssid": "My Network", "password": "secret", "security": "WPA" } }\n// security: WPA, WEP, or nopass for an open network` },
                { type: "WHATSAPP", schema: `{ "data": { "phone": "+919876543210", "message": "Hello!" } }` },
                { type: "INSTAGRAM", schema: `{ "data": { "username": "yourhandle" } }` },
                { type: "VCARD", schema: `{ "data": { "fullName": "Raj Sharma", "organization": "Acme", "title": "Founder", "phone": "+91...", "email": "raj@..." } }` },
                { type: "FACEBOOK", schema: `{ "data": { "url": "https://facebook.com/yourpage" } }` },
                { type: "UPI", schema: `{ "data": { "upiId": "shop@okhdfcbank", "payeeName": "Blue Cafe", "amount": "250.00", "note": "Table 4" } }\n// amount and note optional; a scan opens a payment page` },
                { type: "EVENT", schema: `{ "data": { "title": "Diwali Mela", "start": "2026-11-20T19:00", "end": "2026-11-20T22:30", "timeZone": "Asia/Kolkata", "venue": "Cyber Hub", "link": "https://…" } }\n// start/end: the event's local time in timeZone; end, venue, address, description, organizer, link optional` },
                { type: "FORM", schema: `{ "data": { "title": "Feedback", "notify": true, "fields": [ { "id": "name", "label": "Name", "type": "text", "required": true }, { "id": "rating", "label": "How was it?", "type": "rating" } ] } }\n// field types: text, textarea, email, phone, rating (1–5), select (with "options"); responses → form.submitted webhook` },
                { type: "GOOGLE_REVIEW", schema: `{ "data": { "reviewUrl": "https://g.page/r/.../review" } }\n// or { "placeId": "ChIJ..." }; a scan redirects to Google's review form` },
              ].map((item) => (
                <div key={item.type} className="border border-zinc-800 rounded-xl overflow-hidden bg-zinc-950">
                  <div className="px-4 py-2.5 bg-zinc-900/50 border-b border-zinc-800">
                    <code className="text-violet-300 text-xs font-mono font-semibold">{item.type}</code>
                  </div>
                  <pre className="p-4 text-xs text-zinc-400 font-mono leading-relaxed overflow-x-auto">{item.schema}</pre>
                </div>
              ))}
            </div>
          </section>

          {/* CTA */}
          <div className="border border-line rounded-2xl p-8 bg-paper-pure text-center">
            <h3 className="text-ink font-display font-bold text-xl mb-2">Ready to build?</h3>
            <p className="text-ink-soft text-sm mb-6 max-w-md mx-auto">
              Get your API key from the dashboard and make your first API call in under 60 seconds.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/app/api-keys"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-ink text-white text-sm font-semibold transition-colors"
              >
                <Key size={15} />
                Get API Key
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-line hover:border-ink/30 text-ink-soft hover:text-ink text-sm font-medium transition-colors"
              >
                Create free account
                <ChevronRight size={14} />
              </Link>
            </div>
          </div>

          <p className="text-ink-faint text-xs text-center mt-10">
            Questions? <Link to="/contact" className="text-ink-soft hover:text-ink underline underline-offset-2">Contact support</Link>
          </p>
        </main>
      </div>
    </div>
  )
}

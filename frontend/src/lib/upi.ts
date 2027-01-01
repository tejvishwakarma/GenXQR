/** The UPI payment link, shared by the free UPI code and the counter poster. */

export interface UpiPayment {
  upiId?: string
  name?: string
  amount?: string
  note?: string
}

/**
 * NPCI's UPI link, read directly by GPay, PhonePe, Paytm, BHIM and bank apps.
 * The UPI ID goes in as written (its @ unescaped): some UPI apps don't decode %40.
 */
export function upiPayLink({ upiId = "", name = "", amount = "", note = "" }: UpiPayment): string {
  const pa = upiId.trim().replace(/[^a-zA-Z0-9.@_-]/g, "")
  const typed = amount.trim()
  const am = /^\d{1,6}(\.\d{1,2})?$/.test(typed) && Number(typed) > 0 ? `&am=${Number(typed).toFixed(2)}` : ""
  const tn = note.trim().slice(0, 50)
  return `upi://pay?pa=${pa}&pn=${encodeURIComponent(name.trim())}${am}&cu=INR${tn ? `&tn=${encodeURIComponent(tn)}` : ""}`
}

/** What is wrong with a typed UPI ID, in words for the person typing it; null when it looks right. */
export function upiIdProblem(typed: string): string | null {
  const id = typed.trim()
  if (!id) return "Enter your UPI ID. It is in your UPI app's profile."
  if (!id.includes("@")) return "A UPI ID has an @ in it, like yourshop@okhdfcbank."
  if (/\.(com|in|net|org|co)$/i.test(id)) return "This looks like an email address. A UPI ID ends in a bank or app name, like @okhdfcbank or @ybl."
  if (!/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/.test(id)) return "Check the UPI ID: letters, numbers, dots and dashes, then one @ and the bank or app name, with no spaces."
  return null
}

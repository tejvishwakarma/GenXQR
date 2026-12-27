import type { GuideSection } from "./generator-guides"

/**
 * The written part of /generate/upi-poster (pages/marketing/UPIPosterPage.tsx).
 * Same rules as generator-guides.ts: only what the tool does (lib/upiPoster.ts),
 * and the FAQs are also the page's FAQPage schema. Scanning distances use the
 * one-tenth rule from the print checklist post: the code is about 16 cm wide on
 * A4, 11 cm on A5 and 8 cm on A6.
 */

export const POSTER_SECTIONS: GuideSection[] = [
  {
    heading: "How to make and print your UPI poster",
    blocks: [
      {
        steps: [
          "Type your shop's name as customers know it. Hindi and other Indian languages work too.",
          "Type your UPI ID exactly. You'll find it in the profile of your UPI app, and it looks like yourshop@okhdfcbank.",
          "Pick the paper size and a colour, and add the Hindi line if your customers will like it.",
          "Download the PDF and print it at 100% (actual size), or send the PDF or the image to a print shop on WhatsApp.",
          "Before you put it up, pay yourself ₹1 from another phone. Check that the right name shows, and that the money arrives.",
        ],
      },
      "Thick paper or lamination makes a counter poster last. Choose matte lamination: glossy can throw the shop light back at the camera.",
    ],
  },
  {
    heading: "Which size to choose",
    blocks: [
      {
        list: [
          "A4 is for the wall behind the counter or the shutter. It scans from about 1.5 metres.",
          "A5 is half of A4. It suits a counter stand or the side of a till, and scans from about a metre.",
          "A6 is postcard size, for a small stand or a delivery person's bag. It scans from about 80 cm.",
        ],
      },
      "These distances use the common rule that a code scans from about ten times its width. More on size and paper is in our [print checklist](/blog/qr-codes-that-scan-print-checklist).",
    ],
  },
  {
    heading: "Why there are no app logos on it",
    blocks: [
      "The UPI and BHIM marks belong to NPCI, and the Google Pay, PhonePe and Paytm logos to those companies. They can't be printed without permission, so the poster says \"Scan & pay with any UPI app\" in words instead. The code works the same: every UPI app can read it.",
      "It is your own poster, not an official sticker from a bank or payment app. If yours already gave you a printed code or a sound box, that does the same job, so keep using it.",
    ],
  },
  {
    heading: "Keep the poster safe",
    blocks: [
      {
        list: [
          "Look at it now and then. Fraudsters sometimes stick their own code over a shop's.",
          "Check each payment in your own UPI app, not on the customer's screen. A screenshot can be faked.",
          "Scanning a code is only ever for paying. Nobody needs to scan anything or enter a PIN to receive money or a refund.",
        ],
      },
      "Setting up more than payments? See [QR codes for a kirana store](/use-cases/kirana), or read [which UPI code to print where](/blog/upi-qr-code-for-your-shop).",
    ],
  },
]

export const POSTER_FAQS: { q: string; a: string }[] = [
  {
    q: "Is the UPI QR code poster free?",
    a: "Yes. You can make and download as many as you like, with no account, and there is no GenXQR logo on the poster. Payments go straight to the bank account linked to your UPI ID. GenXQR is not part of the payment and charges nothing.",
  },
  {
    q: "Which apps can scan the poster?",
    a: "Any UPI app: Google Pay, PhonePe, Paytm, BHIM, Amazon Pay, WhatsApp and bank apps that support UPI. The code holds the standard UPI payment link those apps read, so one poster is enough for all of them.",
  },
  {
    q: "Is my UPI ID saved anywhere?",
    a: "No. The poster is made in your browser. Your UPI ID and shop name are not sent to GenXQR and are gone when you close the page.",
  },
  {
    q: "Can I use my personal UPI ID for my shop?",
    a: "The poster works with any UPI ID. If you collect payments as a business, ask your bank or UPI app for a business (merchant) UPI ID. It shows your shop's name to customers before they pay.",
  },
  {
    q: "What if I change my UPI ID?",
    a: "Make a new poster and take the old one down. The UPI ID is part of the printed pattern, so it can't be changed after printing.",
  },
  {
    q: "Can I print a poster with a fixed amount?",
    a: "Not with the poster maker: customers type the amount, which is what a shop counter needs. For one fixed price, make a code with the amount in the free UPI QR code generator and place it in your own design.",
  },
]

// Sample data used only in preview mode (when config.js has no SCRIPT_URL).
(function () {
  function addDays(base, n) {
    var d = new Date(base + "T12:00:00");
    d.setDate(d.getDate() + n);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  var now = new Date();
  var today = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  window.BAKERY_DEMO = {
    ok: true,
    today: today,
    shop: {
      name: "SugarMommy Bakes", tagline: "Homemade with love", whatsapp: "919999999999",
      announcement: "", upiId: "", pickupNote: "The pickup address is shared once your order is confirmed.",
      deliveryNote: "Delivery areas and charges are confirmed by the baker.",
      slots: ["10am - 1pm", "1pm - 4pm", "4pm - 7pm"],
      consentText: "OK to send me occasional reminders and offers on WhatsApp",
      defaultMinNotice: 2, maxPerDay: 5, bookingWindowDays: 180
    },
    menu: [
      { name: "Chocolate Truffle Cake", category: "Cakes", description: "Sample item: rich chocolate sponge with ganache.", image: "",
        flavours: ["Chocolate", "Dark Chocolate"], eggOption: "both", minNotice: 3,
        sizes: [{ label: "500 g", price: 650 }, { label: "1 kg", price: 1200 }] },
      { name: "Vanilla Cupcakes", category: "Cupcakes", description: "Sample item: soft vanilla cupcakes with buttercream.", image: "",
        flavours: ["Vanilla", "Strawberry"], eggOption: "eggless", minNotice: 2,
        sizes: [{ label: "Box of 6", price: 420 }, { label: "Box of 12", price: 800 }] },
      { name: "Custom Birthday Cake", category: "Custom", description: "Sample item: tell us the theme and we will send you a quote.", image: "",
        flavours: ["Chocolate", "Vanilla", "Butterscotch"], eggOption: "both", minNotice: 5,
        sizes: [{ label: "To be quoted", price: null }] }
    ],
    about: { title: "Hello, I am your baker", text: "Sample text: I bake at home in small batches, with real butter and a lot of love.\nEvery cake is made to order, so tell me about your celebration.", photo: "" },
    gallery: [
      { title: "Rose and pistachio cake", category: "Birthday", image: "https://placehold.co/600x750/FDE3EF/C41A64?text=Sample+cake+1", caption: "Sample photo" },
      { title: "Little pink cupcakes", category: "Cupcakes", image: "https://placehold.co/600x450/FFFBE0/6B3E26?text=Sample+cupcakes", caption: "" },
      { title: "Two-tier wedding cake", category: "Wedding", image: "https://placehold.co/600x600/8DB5EE/ffffff?text=Sample+cake+3", caption: "Vanilla with fresh flowers" }
    ],
    blog: [
      { title: "Why I bake to order", date: today, summary: "Sample post: fresher cakes, less waste.", body: "Sample text.\nEverything is baked the day before your event.", image: "" }
    ],
    instagram: { handle: "sugarmommybakes", url: "https://www.instagram.com/sugarmommybakes/", posts: [] },
    blockedDates: [addDays(today, 9)],
    fullDates: [addDays(today, 6)]
  };
})();

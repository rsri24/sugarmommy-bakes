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
    blockedDates: [addDays(today, 9)],
    fullDates: [addDays(today, 6)]
  };
})();

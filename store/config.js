// ChocolateCraft store settings.
//
// token: your Tebex PUBLIC token (creator.tebex.io > Developers > API Keys > "Public Token",
//        it starts with 4 letters and a dash, e.g. "abcd-1234..."). It is safe to put here.
//        NEVER put the Private Key or the server Secret Key in this file: this site is public.
//
// ranks: the perks shown on each card. "match" is compared with the package name on Tebex
//        (lower case), so a Tebex package called "VIP+" gets the VIP+ card. "price" is only
//        shown while the token is empty; once the token is set, prices come from Tebex.
//
// ranks must stay in order, from the lowest to the highest: a player can't buy their own rank or one under it.
// ranksDb: the Firebase database where the server says which rank a player has (the BuyLink plugin fills it).
//        It is a public address. While it is empty, nothing is locked.
window.STORE = {
  ranksDb: "https://chocolatecraft-ranks-default-rtdb.europe-west1.firebasedatabase.app",
  token: "15n0c-3f2c30361b95342b4360b12420c466d517b08ae4",
  ranks: [
    { match: "vip", name: "VIP", colors: ["#E0A21B"], icon: "cookie", price: "€7.90",
      perks: ["[VIP] tag in chat and TAB", "Gold name", "15 items on Quick Buy (instead of 5)"] },
    { match: "vip+", name: "VIP+", colors: ["#55FFFF", "#00AAAA"], icon: "bar", price: "€16.99",
      perks: ["[VIP+] tag", "Name in two blues, letter by letter", "25 items on Quick Buy", "Everything from VIP"] },
    { match: "choco mvp", name: "Choco MVP", colors: ["#FFAA00", "#FFFF55"], icon: "cake", price: "€24.99",
      perks: ["[Choco MVP] tag", "Name in gold and yellow, letter by letter", "40 items on Quick Buy", "Everything from VIP+"] },
    { match: "cocoa king", name: "Cocoa King", colors: ["#AA0000", "#FFAA00"], icon: "crown", price: "€29.99",
      perks: ["[Cocoa King] tag", "Name in red and gold, letter by letter", "60 items on Quick Buy", "Chocolate Blade and Chocolate Pick (soulbound)", "Everything from Choco MVP"] }
  ],
  // Chocolate: one-time packages. "match" is the Tebex package name without the word "gold", so
  // "50 Chocolates" and "50 Gold Chocolate" both work. The server gives it with
  // "chocolate gold give {username} <amount>" (a separate wallet): it only buys dances/cosmetics, never gear or items.
  chocolate: [
    { match: "50 chocolate", name: "50 Chocolates", colors: ["#F4C542", "#FFE9A8"], icon: "cookie", price: "$2.99",
      perks: ["50 Chocolates", "Spend them on dances in the Dance Shop"] },
    { match: "150 chocolate", name: "150 Chocolates", colors: ["#F4C542", "#FFE9A8"], icon: "bar", price: "$7.99",
      perks: ["150 Chocolates", "Spend them on dances in the Dance Shop", "Best for a few dances"] },
    { match: "400 chocolate", name: "400 Chocolates", colors: ["#F4C542", "#FFE9A8"], icon: "crown", price: "$17.99",
      perks: ["400 Chocolates", "Spend them on dances in the Dance Shop", "The best value"] }
  ]
};

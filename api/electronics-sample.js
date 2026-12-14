const category = (slug, name, file = slug) => ({ slug, name, coverImage: `/uploads/categories/${file}.jpg` });
const subcategory = (category, slug, name, file = slug) => ({ category, slug, name, coverImage: `/uploads/subcategories/${file}.jpg` });
const photo = (file, alt) => ({ image: `/uploads/products/${file}.jpg`, alt });
const serial = (primary, secondary = null, status = 'IN_STOCK') => ({ primary, secondary, status });

const products = [
  {
    slug: 'galaxy-s25-5g-256gb', category: 'mobile-devices', subcategory: '5g-smartphones', brand: 'Samsung',
    modelName: 'Galaxy S25 5G (12GB/256GB)', sku: 'SAM-S25-256', price: 7499900, stock: 0, serialized: true,
    description: 'Galaxy S25 5G with 12GB RAM and 256GB storage in Navy.',
    image: photo('galaxy-s25-cover').image, specs: { ram: '12GB', storage: '256GB', color: 'Navy' },
    gallery: [photo('galaxy-s25-front', 'Galaxy S25 Front Display'), photo('galaxy-s25-back', 'Galaxy S25 Rear Camera Module'), photo('galaxy-s25-side', 'Galaxy S25 Side Profile')],
    serials: [serial('356789012345601', '356789012345602'), serial('356789012345611', '356789012345612')],
  },
  {
    slug: 'iphone-16-128gb', category: 'mobile-devices', subcategory: '5g-smartphones', brand: 'Apple',
    modelName: 'iPhone 16 (128GB)', sku: 'APL-IP16-128', price: 7990000, stock: 0, serialized: true,
    description: 'iPhone 16 with 128GB storage in Black.',
    image: photo('iphone-16-cover').image, specs: { storage: '128GB', color: 'Black' },
    gallery: [photo('iphone-16-front', 'iPhone 16 Front View'), photo('iphone-16-back', 'iPhone 16 Back View')],
    serials: [serial('359012345678901', '359012345678902'), serial('359012345678911', '359012345678912', 'SOLD')],
  },
  {
    slug: 'anker-nano-45w-usb-c-charger', category: 'mobile-accessories', subcategory: 'fast-chargers-adapters', brand: 'Anker',
    modelName: 'Nano 45W USB-C Charger', sku: 'ANK-45W-USBC', price: 249900, stock: 30,
    description: '45W charger with one USB-C port.',
    image: photo('anker-45w-cover').image, specs: { wattage: '45W', ports: '1x USB-C' },
    gallery: [photo('anker-45w-ports', 'Anker 45W USB-C Port Closeup')],
  },
  {
    slug: 'boat-airdopes-141-anc', category: 'audio-wearables', subcategory: 'tws-earbuds', brand: 'boAt',
    modelName: 'Airdopes 141 ANC', sku: 'BOT-AD141-BLK', price: 139900, stock: 45,
    description: 'Wireless earbuds with 42 hours of playtime and 32dB active noise cancellation.',
    image: photo('boat-141-cover').image, specs: { playtime: '42h', anc: '32dB' },
  },
  {
    slug: 'asus-zenbook-14-oled', category: 'laptops-computing', subcategory: 'ultrabooks', brand: 'ASUS',
    modelName: 'Zenbook 14 OLED', sku: 'ASU-ZB14-16G', price: 8999000, stock: 0, serialized: true,
    description: 'Zenbook 14 OLED with 16GB RAM and a 512GB SSD.',
    image: photo('zenbook-14-cover').image, specs: { ram: '16GB', ssd: '512GB' },
    gallery: [photo('zenbook-14-open', 'ASUS Zenbook 14 Open Keyboard & Screen'), photo('zenbook-14-ports', 'ASUS Zenbook 14 Side Ports')],
    serials: [serial('SN-ASUS-ZB14-998877')],
  },
];

export const electronicsSample = {
  key: 'mobile-electronics-v1',
  categories: [category('mobile-devices', 'Mobile Devices'), category('mobile-accessories', 'Mobile Accessories'),
    category('audio-wearables', 'Audio & Wearables'), category('laptops-computing', 'Laptops & Computing'),
    category('smart-tvs-entertainment', 'Smart TVs & Entertainment', 'smart-tvs')],
  subcategories: [subcategory('mobile-devices', '5g-smartphones', '5G Smartphones'), subcategory('mobile-devices', 'tablets', 'Tablets'),
    subcategory('mobile-accessories', 'fast-chargers-adapters', 'Fast Chargers & Adapters', 'fast-chargers'), subcategory('mobile-accessories', 'power-banks', 'Power Banks'),
    subcategory('audio-wearables', 'tws-earbuds', 'TWS Earbuds'), subcategory('audio-wearables', 'smartwatches', 'Smartwatches'),
    subcategory('laptops-computing', 'ultrabooks', 'Ultrabooks'), subcategory('smart-tvs-entertainment', '4k-smart-tvs', '4K Smart TVs')],
  products: products.map(product => ({ ...product, name: product.modelName, active: true, minimum: 1 })),
};

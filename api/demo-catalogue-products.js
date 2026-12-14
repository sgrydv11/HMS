const variants = ['Essential', 'Compact', 'Everyday', 'Plus', 'Advanced', 'Studio', 'Travel', 'Performance', 'Pro', 'Signature'];

// Each entry gives a display name and an illustrative base price in rupees.
const models = {
  'audio/general': ['Audio Accessory Kit', 399],
  'charging/general': ['Charging Accessory Kit', 449],
  'gadgets/general': ['Desktop Gadget Kit', 599],
  'mobile-accessories/general': ['Mobile Accessory Kit', 299],
  'bluetooth-speakers': ['Bluetooth Speaker', 899],
  soundbars: ['Soundbar', 3999],
  'wired-earphones': ['Wired Earphones', 249],
  neckbands: ['Wireless Neckband', 749],
  'home-theater-systems': ['Home Theater System', 6999],
  smartwatches: ['Smartwatch', 1499],
  'tws-earbuds': ['TWS Earbuds', 799],
  'fitness-bands': ['Fitness Band', 899],
  'smart-rings': ['Smart Ring', 2499],
  'over-ear-headphones': ['Over-Ear Headphones', 1299],
  'gaming-headsets': ['Gaming Headset', 999],
  'gan-chargers': ['GaN Charger', 799],
  'wireless-chargers': ['Wireless Charger', 599],
  'car-chargers': ['Car Charger', 349],
  'usb-c-lightning-cables': ['Charging Cable', 199],
  'multi-port-charging-stations': ['Multi-Port Charging Station', 1199],
  'smart-home-devices': ['Smart Home Device', 649],
  'action-cameras': ['Action Camera', 3999],
  'gimbals-tripods': ['Gimbal & Tripod Kit', 1499],
  'portable-projectors': ['Portable Projector', 5999],
  'car-dashcams': ['Car Dashcam', 2499],
  'vr-headsets': ['VR Headset', 1999],
  ultrabooks: ['Ultrabook', 43999],
  'gaming-laptops': ['Gaming Laptop', 62999],
  'business-laptops': ['Business Laptop', 35999],
  monitors: ['Monitor', 6499],
  'keyboards-mice': ['Keyboard & Mouse Kit', 599],
  'external-ssds-hard-drives': ['External Storage Drive', 2299],
  'routers-networking': ['Wi-Fi Router', 1299],
  '5g-smartphones': ['5G Smartphone', 10999],
  tablets: ['Tablet', 8499],
  'feature-phones': ['Feature Phone', 1099],
  'refurbished-smartphones': ['Refurbished Smartphone', 5499],
  'foldable-phones': ['Foldable Smartphone', 54999],
  'e-readers': ['E-Reader', 8499],
  'fast-chargers-adapters': ['Fast Charging Adapter', 449],
  'power-banks': ['Power Bank', 749],
  'phone-cases-covers': ['Phone Case', 199],
  'tempered-glass-screen-protectors': ['Tempered Glass Protector', 129],
  'mobile-holders-stands': ['Mobile Stand', 249],
  'stylus-pens': ['Stylus Pen', 349],
  'camera-lens-protectors': ['Camera Lens Protector', 149],
  '4k-smart-tvs': ['4K Smart TV', 19999],
  'oled-qled-tvs': ['OLED & QLED Series TV', 39999],
  'hd-full-hd-smart-tvs': ['HD Smart TV', 11999],
  'streaming-sticks-boxes': ['Streaming Media Player', 1699],
  'tv-wall-mounts': ['TV Wall Mount', 499],
};

export async function seedDemoCatalogueProducts(database) {
  const subcategories = await database.subcategories();
  const products = subcategories.flatMap(({ category, slug, name }) => {
    const [model, basePrice] = models[`${category}/${slug}`] ?? models[slug] ?? [name, 499];
    const groupCode = createHash('sha256').update(`${category}/${slug}`).digest('hex').slice(0, 10);
    return variants.map((variant, index) => {
      const number = String(index + 1).padStart(2, '0');
      const modelName = `${model} ${variant}`;
      const sku = `HMS-DEMO-${groupCode.toUpperCase()}-${number}`;
      const path = `${category}-${slug}`.slice(0, 56).replace(/-$/, '');
      const price = (basePrice + Math.round(basePrice * index / 10)) * 100;
      return {
        category, subcategory: slug, slug: `${sku.toLowerCase()}-${path}`,
        name: `${modelName} (Demo)`, brand: 'Hidayah Demo', modelName, sku,
        description: `Sample ${modelName.toLowerCase()} listing with illustrative pricing and stock.`,
        price, stock: 10 + index * 3, minimum: 1, active: true, image: null,
      };
    });
  });
  await database.seed({ key: 'demo-catalogue-products-v1', products });
}
import { createHash } from 'node:crypto';


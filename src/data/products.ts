// ARQUIVO DE DADOS DOS PRODUTOS 📝
// DICA: Para pausar um produto (Esgotado), mude disponivel para: false

export type ProductCategory = string;

export type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  oldPrice?: number; // <--- PREÇO ORIGINAL PARA EXIBIR DESCONTO
  image: string;
  /** Miniatura opcional (~360 px) da mesma foto; ausente = usa `image`. */
  thumbImage?: string;
  category: ProductCategory;
  disponivel: boolean;
  /** Só no lado público: itens do combo que o Gestor pausou (ver comboAvailability). */
  pausedComponents?: string[];
  isSuggestion?: boolean;
  promoPlacement?: "home_showcase" | "none";
  sortOrder?: number;
  addonIds?: string[];
  /** V86 R4: número mínimo de adicionais escolhidos por unidade (padrão 0). */
  minAddonSelections?: number;
  /** V86 R4: número máximo por unidade (padrão 20). */
  maxAddonSelections?: number;
  /** V86 R5: grupos independentes, em que cada adicional pertence a um único grupo. */
  addonGroups?: import("@/lib/catalogModifierGroups").AddonChoiceGroup[];
  detailsTitle?: string;
  detailsItems?: string[];
  /** R246: somente ingredientes explicitamente autorizados pelo Admin; sem venda individual ativa. */
  removableIngredients?: import("@/lib/catalogRemovableIngredients").CatalogRemovableIngredient[];
  /** Declarado pelo dono: a lista de ingredientes está completa (nunca é ligado automaticamente). */
  ingredientsComplete?: boolean;
  /** Declarado pelo dono: este item é preparado como está, sem retirada de ingredientes (diferente de "ainda não definido"). */
  noRemovalsAllowed?: boolean;
  includedExtras?: string;
  bundleItems?: Array<{ productId: string; quantity: number; note?: string }>;
  /** Endereco publico opcional. Quando vazio, o site deriva um slug estavel do ID. */
  publicSlug?: string;
  /** Secao publica opcional, por exemplo ofertas-da-familia ou lanches. */
  publicSection?: string;
  /** Oferta adicional explicitamente configurada para este produto. */
  upsellProductId?: string;
  /** Preço unitário explícito do upsell; nunca inferido do valor do combo. */
  upsellUnitPrice?: number;
};

export const products: Product[] = [

  {
    id: "combo-7-uai",
    name: "Combo 7 Uai",
    description: "Sete Uai na mesa pra dividir com a família toda.",
    price: 69.99,
    oldPrice: 90.00,
    image: "/img/combo-7-uai.webp",
    category: "promocoes",
    disponivel: true,
    isSuggestion: false,
    promoPlacement: "home_showcase",
    sortOrder: 6,
    detailsTitle: "O que vem no Combo 7 Uai?",
    detailsItems: [
      "7 lanches Uai",
    ],
    includedExtras: "Acompanha ketchup e molho verde da casa.",
    bundleItems: [
      { productId: "uai", quantity: 7 },
    ],
  },


  // ==========================================================
  // V35.1 — OFERTAS DA FAMÍLIA
  // Imagens temporárias: produto-base.
  // As artes oficiais podem ser enviadas posteriormente no Admin.
  // ==========================================================

  {
    id: "combo-familia-uai",
    name: "Combo Família Uai",
    description: "Cinco Uai e uma Kuat de 2L pra chamar a família pra mesa.",
    price: 59.99,
    oldPrice: 82.00,
    image: "/img/combo-familia-uai.webp",
    category: "promocoes",
    disponivel: true,
    isSuggestion: false,
    promoPlacement: "home_showcase",
    sortOrder: 1,
    detailsTitle: "O que vem no Combo Família Uai?",
    detailsItems: [
      "5 lanches Uai",
      "1 Kuat 2L",
    ],
    includedExtras: "Acompanha molho verde da casa.",
    bundleItems: [
      { productId: "uai", quantity: 5 },
      { productId: "kuat-2l", quantity: 1 },
    ],
  },

  {
    id: "combo-bitela-oferta",
    name: "Combo Bitela",
    description: "Quatro Bitelas bem recheados e uma Kuat de 2L pra dividir com a galera.",
    price: 72.99,
    oldPrice: 105.00,
    image: "/img/combo-bitela.webp",
    category: "promocoes",
    disponivel: true,
    isSuggestion: false,
    promoPlacement: "home_showcase",
    sortOrder: 2,
    detailsTitle: "O que vem no Combo Bitela?",
    detailsItems: [
      "4 lanches Bitela",
      "1 Kuat 2L",
    ],
    includedExtras: "Acompanha molho verde da casa.",
    bundleItems: [
      { productId: "bitela", quantity: 4 },
      { productId: "kuat-2l", quantity: 1 },
    ],
  },

  {
    id: "combo-apruma-oferta",
    name: "Combo Apruma",
    description: "Quatro Apruma completos e uma Fanta de 1L pra repartir à vontade.",
    price: 79.98,
    oldPrice: 110.00,
    image: "/img/combo-apruma.webp",
    category: "promocoes",
    disponivel: true,
    isSuggestion: false,
    promoPlacement: "home_showcase",
    sortOrder: 3,
    detailsTitle: "O que vem no Combo Apruma?",
    detailsItems: [
      "4 lanches Apruma",
      "1 Fanta 1L",
    ],
    includedExtras: "Acompanha molho verde da casa.",
    bundleItems: [
      { productId: "apruma", quantity: 4 },
      { productId: "fanta-1l", quantity: 1 },
    ],
  },

  {
    id: "combo-4-uai",
    name: "Combo 4 Uai",
    description: "Quatro Uai pra dividir com quem estiver por perto.",
    price: 41.99,
    oldPrice: 52.00,
    image: "/img/combo-4-uai.webp",
    category: "promocoes",
    disponivel: true,
    isSuggestion: false,
    promoPlacement: "home_showcase",
    sortOrder: 4,
    detailsTitle: "O que vem no Combo 4 Uai?",
    detailsItems: [
      "4 lanches Uai",
    ],
    includedExtras: "Acompanha ketchup e molho verde da casa.",
    bundleItems: [
      { productId: "uai", quantity: 4 },
    ],
  },

  {
    id: "combo-armaria-oferta",
    name: "Combo Armaria",
    description: "Quatro Armaria bem servidos e uma Kuat de 2L pra todo mundo.",
    price: 67.99,
    oldPrice: 86.00,
    image: "/img/combo-armaria.webp",
    category: "promocoes",
    disponivel: true,
    isSuggestion: false,
    promoPlacement: "home_showcase",
    sortOrder: 5,
    detailsTitle: "O que vem no Combo Armaria?",
    detailsItems: [
      "4 lanches Armaria",
      "1 Kuat 2L",
    ],
    includedExtras: "Acompanha molho verde da casa.",
    bundleItems: [
      { productId: "armaria", quantity: 4 },
      { productId: "kuat-2l", quantity: 1 },
    ],
  },

  // =========================================
  // 🔥 PROMOÇÕES
  // =========================================

  // --- NOVAS PROMOÇÕES (EM DESTAQUE) ---

  // --- PROMOÇÕES EXISTENTES ---
  {
    id: "promo-1",
    name: "2 UAI + 1 COCA 310ml",
    description: "Especial 4 Anos! 2 Burgers 'Uai' completinhos + Coca-Cola 310ml geladinha.",
    price: 29.99,
    image: "/img/promo10.webp",
    category: "promocoes",
    disponivel: false,
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["2 Burgers Uai", "1 Coca-Cola 310ml"],
    bundleItems: [
      { productId: "uai", quantity: 2 },
      { productId: "coca-310", quantity: 1 },
    ],
    includedExtras: 'Os Burgers Uai acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "promo-2",
    name: "5 Uai + 1 Kuat 2L (Brinde)",
    description: "Compre 5 Burgers Uai e leve 1 Kuat 2L por nossa conta! 🎁",
    price: 64.99,
    image: "/img/promo9.webp",
    category: "promocoes",
    disponivel: true,
    isSuggestion: true,
    promoPlacement: "none",
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["5 Burgers Uai", "1 Kuat 2L (brinde)"],
    bundleItems: [
      { productId: "uai", quantity: 5 },
      { productId: "kuat-2l", quantity: 1 },
    ],
    includedExtras: 'Os Burgers Uai acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "promo-3",
    name: "4 Armaria",
    description: "A queridinha da galera! 4 Burgers Armaria no super desconto.",
    price: 59.99,
    image: "/img/promo8.webp",
    category: "promocoes",
    disponivel: true,
    isSuggestion: true,
    promoPlacement: "none",
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["4 Burgers Armaria"],
    bundleItems: [
      { productId: "armaria", quantity: 4 },
    ],
    includedExtras: 'Os Burgers Armaria acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "promo-4",
    name: "5 Burgers Uai",
    description: "Pra família toda! 5 Burgers Uai recheados no precinho.",
    price: 54.00,
    image: "/img/promo6.webp",
    category: "promocoes",
    disponivel: false,
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["5 Burgers Uai"],
    bundleItems: [
      { productId: "uai", quantity: 5 },
    ],
    includedExtras: 'Os Burgers Uai acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "promo-5",
    name: "4 Trem + 1 Fanta 1L",
    description: "O clássico da família! 4 Burgers Trem + Fanta 1L.",
    price: 49.99,
    image: "/img/promo5.webp",
    category: "promocoes",
    disponivel: false,
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["4 Burgers Trem", "1 Fanta 1L"],
    bundleItems: [
      { productId: "trem", quantity: 4 },
      { productId: "fanta-1l", quantity: 1 },
    ],
    includedExtras: 'Os Burgers Trem acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "promo-6",
    name: "3 Trem + 1 Fanta 1L",
    description: "3 Burgers Trem + 1 Fanta 1L.",
    price: 44.99,
    image: "/img/promo4.webp",
    category: "promocoes",
    disponivel: true,
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["3 Burgers Trem", "1 Fanta 1L"],
    bundleItems: [
      { productId: "trem", quantity: 3 },
      { productId: "fanta-1l", quantity: 1 },
    ],
    includedExtras: 'Os Burgers Trem acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "promo-7",
    name: "4 TremBão + 1 Fanta 1L",
    description: "O maior hot dog da casa! 4 TremBão com purê cremoso + Fanta 1L.",
    price: 59.99,
    image: "/img/promo7.webp",
    category: "promocoes",
    disponivel: false,
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["4 TremBão", "1 Fanta 1L"],
    bundleItems: [
      { productId: "trembao", quantity: 4 },
      { productId: "fanta-1l", quantity: 1 },
    ]
  },
  {
    id: "promo-8",
    name: "2 Burgers Peleja",
    description: "Bora artesanar o bolso! Dois Burgers artesanais 'Peleja' no precinho!",
    price: 39.99,
    image: "/img/promo3.webp",
    category: "promocoes",
    disponivel: false,
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["2 Burgers Peleja"],
    bundleItems: [
      { productId: "peleja", quantity: 2 },
    ],
    includedExtras: 'Os Burgers Peleja acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "promo-9",
    name: "3 Hot Dog Padaná",
    description: "3 Padaná completos, perfeitos pra dividir com a galera!",
    price: 37.99,
    image: "/img/promo2.webp",
    category: "promocoes",
    disponivel: false,
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["3 Hot Dogs Padaná"],
    bundleItems: [
      { productId: "padana", quantity: 3 },
    ]
  },
  {
    id: "promo-10",
    name: "2 Purizin + 1 Fanta 1L",
    description: "2 Hot Dogs 'Purizin' com purê cremoso + 1 Fanta 1L geladinha!",
    price: 34.99,
    image: "/img/promo1.webp",
    category: "promocoes",
    disponivel: false,
    detailsTitle: 'O que vem nesta promoção?',
    detailsItems: ["2 Hot Dogs Purizin", "1 Fanta 1L"],
    bundleItems: [
      { productId: "purizin", quantity: 2 },
      { productId: "fanta-1l", quantity: 1 },
    ]
  },

  // =========================================
  // 🧡 COMBOS
  // =========================================
  {
    id: "combo-casal-trad",
    name: "Combo Casal Tradicional",
    description: "2 Burgers Trem + 1 Fanta 1L.",
    price: 34.99,
    image: "/img/combo1.webp",
    category: "combos",
    disponivel: true,
    isSuggestion: true,
    promoPlacement: "none",
    detailsTitle: 'O que vem no Combo Casal Tradicional?',
    detailsItems: ["2 Burgers Trem", "1 Fanta 1L"],
    bundleItems: [
      { productId: "trem", quantity: 2 },
      { productId: "fanta-1l", quantity: 1 },
    ],
    includedExtras: 'Os Burgers Trem acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "combo-casal-art",
    name: "Combo Casal Artesanal",
    description: "2 Burgers Peleja + 1 Fanta 1L.",
    price: 49.99,
    image: "/img/combo2.webp",
    category: "combos",
    disponivel: true,
    isSuggestion: true,
    detailsTitle: 'O que vem no Combo Casal Artesanal?',
    detailsItems: ["2 Burgers Peleja", "1 Fanta 1L"],
    bundleItems: [
      { productId: "peleja", quantity: 2 },
      { productId: "fanta-1l", quantity: 1 },
    ],
    includedExtras: 'Os Burgers Peleja acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "combo-familia-trad",
    name: "Combo Família Tradicional",
    description: "4 Burgers Trem + 1 Kuat 2L.",
    price: 59.99,
    image: "/img/combo3.webp",
    category: "combos",
    disponivel: true,
    isSuggestion: true,
    detailsTitle: 'O que vem no Combo Família Tradicional?',
    detailsItems: ["4 Burgers Trem", "1 Kuat 2L"],
    bundleItems: [
      { productId: "trem", quantity: 4 },
      { productId: "kuat-2l", quantity: 1 },
    ],
    includedExtras: 'Os Burgers Trem acompanham molho verde da casa e ketchup em sachê.'
  },
  {
    id: "combo-familia-art",
    name: "Combo Família Artesanal",
    description: "4 Burgers Peleja + 1 Kuat 2L.",
    price: 84.99,
    image: "/img/combo4.webp",
    category: "combos",
    disponivel: true,
    isSuggestion: true,
    detailsTitle: 'O que vem no Combo Família Artesanal?',
    detailsItems: ["4 Burgers Peleja", "1 Kuat 2L"],
    bundleItems: [
      { productId: "peleja", quantity: 4 },
      { productId: "kuat-2l", quantity: 1 },
    ],
    includedExtras: 'Os Burgers Peleja acompanham molho verde da casa e ketchup em sachê.'
  },

  // =========================================
  // 🍔 TRADICIONAIS
  // =========================================
  {
    id: "bao",
    name: "Bão",
    description: "Pão, hambúrguer, alface, tomate, presunto e mussarela. Acompanha ketchup sachê.",
    price: 11.00,
    image: "/img/bao.webp",
    category: "tradicionais",
    disponivel: true
  },
  {
    id: "uai",
    name: "Uai",
    description: "Pão, hambúrguer, milho, bacon, alface, tomate, presunto e mussarela.",
    price: 13.00,
    image: "/img/uai.webp",
    category: "tradicionais",
    disponivel: true,

    detailsTitle: "O que vem no Uai?",

    detailsItems: ["Pão", "Hambúrguer", "Milho", "Bacon", "Alface", "Tomate", "Presunto", "Mussarela"],

    includedExtras: "Nossa maionese temperada — o famoso molho verde da casa — e ketchup em sachê.",
  },
  {
    id: "trem",
    name: "Trem",
    description: "Pão, hambúrguer, salsicha, bacon, milho, alface, tomate, presunto e mussarela.",
    price: 14.00,
    image: "/img/trem.webp",
    category: "tradicionais",
    disponivel: true,

    detailsTitle: "O que vem no Trem?",

    detailsItems: ["Pão", "Hambúrguer", "Salsicha", "Bacon", "Milho", "Alface", "Tomate", "Presunto", "Mussarela"],

    includedExtras: "Nossa maionese temperada — o famoso molho verde da casa — e ketchup em sachê.",
  },
  {
    id: "cadim",
    name: "Cadim",
    description: "Pão, hambúrguer, 1 filé de frango, bacon, milho, salsicha, alface, tomate, presunto e mussarela.",
    price: 17.00,
    image: "/img/cadim.webp",
    category: "tradicionais",
    disponivel: true
  },
  {
    id: "armaria",
    name: "Armaria",
    description: "Pão, 1 hambúrguer, 1 filé de frango, bacon, milho, batata palha, alface, tomate, salsicha, presunto e mussarela.",
    price: 18.00,
    image: "/img/armaria.webp",
    category: "tradicionais",
    disponivel: true,

    detailsTitle: "O que vem no Armaria?",

    detailsItems: ["Pão", "Hambúrguer", "Filé de frango", "Bacon", "Milho", "Batata palha", "Alface", "Tomate", "Salsicha", "Presunto", "Mussarela"],

    includedExtras: "Nossa maionese temperada — o famoso molho verde da casa — e ketchup em sachê.",
  },
  {
    id: "bitela",
    name: "Bitela",
    description: "Pão, 2 hambúrgueres, filé de frango, bacon, milho, batata palha, alface, salsicha, tomate, presunto e mussarela.",
    price: 22.00,
    image: "/img/bitela.webp",
    category: "tradicionais",
    disponivel: true,

    detailsTitle: "O que vem no Bitela?",

    detailsItems: ["Pão", "2 hambúrgueres", "Filé de frango", "Bacon", "Milho", "Batata palha", "Alface", "Salsicha", "Tomate", "Presunto", "Mussarela"],

    includedExtras: "Nossa maionese temperada — o famoso molho verde da casa — e ketchup em sachê.",
  },
  {
    id: "apruma",
    name: "Apruma",
    description: "Pão, 3 hambúrgueres, filé de frango, bacon, salsicha, milho, batata palha, alface, tomate, 2 presuntos e 2 mussarelas.",
    price: 25.00,
    image: "/img/apruma.webp",
    category: "tradicionais",
    disponivel: true,

    detailsTitle: "O que vem no Apruma?",

    detailsItems: ["Pão", "3 hambúrgueres", "Filé de frango", "Bacon", "Salsicha", "Milho", "Batata palha", "Alface", "Tomate", "2 presuntos", "2 mussarelas"],

    includedExtras: "Nossa maionese temperada — o famoso molho verde da casa — e ketchup em sachê.",
  },

  // =========================================
  // 🍔 ARTESANAIS
  // =========================================
  {
    id: "peleja",
    name: "Peleja",
    description: "Pão, hambúrguer artesanal, filé de frango, bacon, milho e batata palha.",
    price: 26.00,
    image: "/img/peleja.webp",
    category: "artesanais",
    disponivel: true,

    detailsTitle: "O que vem no Peleja?",

    detailsItems: ["Pão", "Hambúrguer artesanal", "Filé de frango", "Bacon", "Milho", "Batata palha"],

    includedExtras: "Nossa maionese temperada — o famoso molho verde da casa — e ketchup em sachê.",
  },
  {
    id: "tudibom",
    name: "Tudibom",
    description: "Pão, 2 hambúrgueres artesanais, 1 filé de frango, bacon e milho.",
    price: 28.50,
    image: "/img/tudibom.webp",
    category: "artesanais",
    disponivel: true
  },
  {
    id: "custoso",
    name: "Custoso",
    description: "Pão, 2 hambúrgueres artesanais, 2 filés de frango, bacon e milho.",
    price: 31.00,
    image: "/img/custoso.webp",
    category: "artesanais",
    disponivel: true
  },

  // =========================================
  // 🌭 HOT DOGS
  // =========================================
  {
    id: "nigucim",
    name: "Nigucim",
    description: "Pão, molho, salsicha, milho, batata palha, ketchup e maionese.",
    price: 10.00,
    image: "/img/nigucim.webp",
    category: "hotdogs",
    disponivel: false
  },
  {
    id: "simprao",
    name: "Simprão",
    description: "Pão, molho, salsicha, milho, batata palha, bacon, ketchup e maionese.",
    price: 12.00,
    image: "/img/simprao.webp",
    category: "hotdogs",
    disponivel: false
  },
  {
    id: "nimin",
    name: "Nimin",
    description: "Pão, molho, 2 salsichas, milho, batata palha, bacon, vinagrete, ketchup e maionese.",
    price: 13.00,
    image: "/img/nimin.webp",
    category: "hotdogs",
    disponivel: false
  },
  {
    id: "padana",
    name: "Padaná",
    description: "Pão, molho, 2 salsichas, milho, batata palha, bacon, vinagrete, mussarela, ketchup e maionese.",
    price: 15.00,
    image: "/img/padana.webp",
    category: "hotdogs",
    disponivel: false
  },
  {
    id: "purizin",
    name: "Purizin",
    description: "Com purê! Pão, molho, milho, purê de batata, 1 salsicha e batata palha.",
    price: 14.00,
    image: "/img/purizin.webp",
    category: "hotdogs",
    disponivel: false
  },
  {
    id: "trembao",
    name: "Trembão",
    description: "Com purê! Pão, molho, milho, purê de batata, 2 salsichas, bacon, mussarela, batata palha e vinagrete.",
    price: 17.00,
    image: "/img/trembao.webp",
    category: "hotdogs",
    disponivel: false
  },

  // =========================================
  // 🥤 BEBIDAS
  // =========================================
  {
    id: "coca-200",
    name: "Coca-Cola 200ml",
    description: "Garrafinha individual.",
    price: 4.00,
    image: "/img/coca.webp",
    category: "bebidas",
    disponivel: true
  },
  {
    id: "delvalle-uva",
    name: "Del Valle Uva 450ml",
    description: "Suco de uva, pra acompanhar o lanche.",
    price: 5.00,
    image: "/img/delvalle-uva.webp",
    category: "bebidas",
    disponivel: true
  },
  {
    id: "delvalle-laranja",
    name: "Del Valle Laranja 450ml",
    description: "Suco de laranja, pra acompanhar o lanche.",
    price: 5.00,
    image: "/img/delvalle-laranja.webp",
    category: "bebidas",
    disponivel: true
  },
  {
    id: "coca-310",
    name: "Coca-Cola 310ml",
    description: "Lata individual.",
    price: 5.50,
    image: "/img/coca-lata.webp",
    category: "bebidas",
    disponivel: true
  },
  {
    id: "coca-310-zero",
    name: "Coca-Cola 310ml Zero",
    description: "Lata individual, sem açúcar.",
    price: 5.50,
    image: "/img/coca-lata-zero.webp",
    category: "bebidas",
    disponivel: true
  },
  {
    id: "fanta-1l",
    name: "Fanta 1L",
    description: "Garrafa de 1 litro, boa pra dividir em dois.",
    price: 8.00,
    image: "/img/fanta.webp",
    category: "bebidas",
    disponivel: true,
    isSuggestion: true
  },
  {
    id: "coca-1l",
    name: "Coca-Cola 1L",
    description: "Garrafa de 1 litro, boa pra dividir em dois.",
    price: 9.00,
    image: "/img/coca-1l.webp",
    category: "bebidas",
    disponivel: true,
    isSuggestion: true
  },
  {
    id: "coca-1l-zero",
    name: "Coca-Cola 1L Zero",
    description: "Garrafa de 1 litro, sem açúcar.",
    price: 9.00,
    image: "/img/coca-1l-zero.webp",
    category: "bebidas",
    disponivel: true
  },
  {
    id: "kuat-2l",
    name: "Kuat Guaraná 2L",
    description: "Garrafa de 2 litros, pra dividir com a família.",
    price: 10.00,
    image: "/img/kuat.webp",
    category: "bebidas",
    disponivel: true
  },
  {
    id: "coca-2l",
    name: "Coca-Cola 2L",
    description: "Garrafa de 2 litros, pra dividir com a família.",
    price: 13.00,
    image: "/img/coca-2l.webp",
    category: "bebidas",
    disponivel: true
  }
];

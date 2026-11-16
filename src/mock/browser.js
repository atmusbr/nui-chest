/**
 * Mock do ambiente NUI/FiveM usado exclusivamente no navegador durante o dev.
 * Simula callbacks fetchNui, mensagens SendNUIMessage e a cena atrás da NUI.
 */
import isBrowser from "@utils/isBrowser";

if (import.meta.env.DEV && isBrowser()) {

  const notifyResult = (success, message, result = success) => {
    if (message) {
      window.postMessage({
        Action: "Notify",
        Payload: { Title: success ? "Sucesso" : "Atenção", Message: message, Type: success ? "verde" : "amarelo" },
      }, "*");
    }

    return result;
  };

  const RESOURCE = "chest";
  const THEME_URL = "https://cdn.atmus.dev.br/theme.json";
  const BACKGROUND_URL = "https://cdn.atmus.dev.br/background-blur.jpg";
  const FAVICON_URL = "https://cdn.atmus.dev.br/favicon.png";

  const groups = {
    Admin: { Name: "Administração" },
    Police: { Name: "Polícia" },
    Paramedic: { Name: "Paramédicos" },
    Mechanic: { Name: "Mecânicos" },
    Burgershot: { Name: "Burger Shot" },
    Ballas: { Name: "Ballas" },
    Vagos: { Name: "Vagos" },
  };

  // Rótulos definidos pelo server (não hardcode no Vue) — replicados aqui só
  // pra alimentar o mock, exatamente como `Modes` em server/admin.lua.
  const modes = [
    { Value: "1", Label: "Administrativo (Geral + Pessoal)" },
    { Value: "2", Label: "Padrão (Abrir)" },
    { Value: "3", Label: "Bandeja (Tray)" },
    { Value: "4", Label: "Padrão + Metas" },
  ];

  let nextId = 6;
  let chests = [
    {
      Id: 1,
      Name: "Baú da Delegacia",
      Coords: { x: 441.84, y: -982.05, z: 30.69 },
      Mode: "1",
      InteractionDistance: 1.25,
      Weight: 1000,
      Slots: 80,
      Webhook: "",
      Groups: ["Police", "Admin"],
      Passports: [{ Passport: 1, Name: "João Silva" }],
    },
    {
      Id: 2,
      Name: "Baú do Depósito Mecânico",
      Coords: { x: -347.52, y: -133.41, z: 39.01 },
      Mode: "2",
      InteractionDistance: 1.5,
      Weight: 750,
      Slots: 60,
      Webhook: "",
      Groups: ["Mechanic"],
      Passports: [],
    },
    {
      Id: 3,
      Name: "Bandeja do Burger Shot",
      Coords: { x: -1196.54, y: -892.19, z: 14.0 },
      Mode: "3",
      InteractionDistance: 1.0,
      Weight: 300,
      Slots: 30,
      Webhook: "",
      Groups: ["Burgershot"],
      Passports: [{ Passport: 24, Name: "Arthur Ribeiro" }],
    },
    {
      Id: 4,
      Name: "Baú de Recompensas Semanais",
      Coords: { x: 312.06, y: -571.14, z: 43.28 },
      Mode: "4",
      InteractionDistance: 1.25,
      Weight: 500,
      Slots: 50,
      Webhook: "https://discord.com/api/webhooks/000000000000000000/mock",
      Groups: ["Admin"],
      Passports: [],
    },
    {
      Id: 5,
      Name: "Cofre Administrativo",
      Coords: { x: -105.42, y: 6472.16, z: 31.63 },
      Mode: "1",
      InteractionDistance: 1.25,
      Weight: 2000,
      Slots: 100,
      Webhook: "",
      Groups: ["Admin", "Police"],
      Passports: [
        { Passport: 1, Name: "João Silva" },
        { Passport: 12, Name: "Marina Costa" },
      ],
    },
  ];

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const send = (Action, Payload) =>
    window.postMessage({ Action, Payload }, "*");
  const adminPayload = (Form) => ({
    Chests: clone(chests),
    Modes: clone(modes),
    ...(Form ? { Form: clone(Form) } : {}),
  });

  if (typeof window.GetParentResourceName !== "function") {
    window.GetParentResourceName = () => RESOURCE;
  }

  const realFetch = window.fetch.bind(window);
  let themeCache = null;

  const getTheme = async () => {
    if (themeCache) return themeCache;
    try {
      const response = await realFetch(THEME_URL);
      themeCache = await response.json();
    } catch (error) {
      console.warn("[mock] Falha ao buscar o tema; usando defaults.", error);
      themeCache = {};
    }
    return { ...themeCache, groups };
  };

  const knownUsers = {
    1: "João Silva",
    12: "Marina Costa",
    24: "Arthur Ribeiro",
    42: "Camila Santos",
    77: "Pedro Oliveira",
  };

  const callbacks = {
    Theme: getTheme,
    AdminClose: (body) => {
      console.log("[mock] AdminClose", body);
      return true;
    },
    SaveChest: (body) => {
      const current = body.Id
        ? chests.find((chest) => chest.Id === body.Id)
        : null;
      const saved = {
        ...clone(body),
        Id: body.Id || nextId++,
        // Defesa em profundidade, igual ao server real: nome travado após criado.
        Name: current ? current.Name : (body.Name || "").trim(),
        Mode: body.Mode || "2",
        InteractionDistance: Number(body.InteractionDistance) || 1.25,
        Weight: Number(body.Weight) || 500,
        Slots: Number(body.Slots) || 50,
        Webhook: body.Webhook || "",
        Groups: body.Groups || [],
        Passports: body.Passports || [],
      };
      if (!saved.Coords)
        return notifyResult(false, "Selecione a localização do baú no mapa.");
      if (!current && !saved.Name)
        return notifyResult(false, "Informe um nome para o baú.");

      const index = chests.findIndex((chest) => chest.Id === saved.Id);
      if (index >= 0) chests.splice(index, 1, saved);
      else chests.push(saved);
      chests.sort((a, b) => a.Id - b.Id);
      return notifyResult(true, current ? "Baú atualizado." : "Baú criado.", clone(saved));
    },
    DeleteChest: ({ Id }) => {
      chests = chests.filter((chest) => chest.Id !== Id);
      return true;
    },
    PlayerName: ({ Passport }) => {
      const id = Number(Passport);
      if (!id || id > 99999) return false;
      return { Passport: id, Name: knownUsers[id] || `Usuário ${id}` };
    },
    GoToChest: ({ Id }) => {
      console.log(`[mock] Teleporte simulado para o baú #${Id}.`);
      return chests.some((chest) => chest.Id === Id);
    },
    SelectChestZone: (body) => {
      const form = clone(body);
      const base = form.Coords || { x: 0, y: 0, z: 30 };
      form.Coords = {
        x: base.x + (Math.random() * 10 - 5),
        y: base.y + (Math.random() * 10 - 5),
        z: base.z,
      };
      setTimeout(() => send("AdminClose"), 10);
      setTimeout(() => send("AdminOpen", adminPayload(form)), 80);
      return true;
    },
  };

  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : (input?.url ?? "");
    const match = /^https?:\/\/(?:chest|vrp|nui-fallback)\/(.+)$/.exec(url);
    if (!match) return realFetch(input, init);

    let body = {};
    try {
      if (init?.body) body = JSON.parse(init.body);
    } catch {
      // Corpo não-JSON: mantém objeto vazio.
    }

    const handler = callbacks[match[1]];
    const data = handler ? await handler(body) : {};
    console.log(`[mock] ${match[1]}`, body, data);
    return new Response(JSON.stringify(data ?? {}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const applyAssets = () => {
    let icon = document.querySelector("link[rel~='icon']");
    if (!icon) {
      icon = document.createElement("link");
      icon.rel = "icon";
      document.head.appendChild(icon);
    }
    icon.href = FAVICON_URL;

    const style = document.body.style;
    style.backgroundImage = `url("${BACKGROUND_URL}")`;
    style.backgroundSize = "cover";
    style.backgroundPosition = "center";
    style.backgroundRepeat = "no-repeat";
  };
  if (document.body) applyAssets();
  else document.addEventListener("DOMContentLoaded", applyAssets);

  window.nui = {
    send,
    openAdmin: (id) => {
      const form = id ? chests.find((chest) => chest.Id === Number(id)) : undefined;
      send("AdminOpen", adminPayload(form));
    },
    closeAdmin: () => send("AdminClose"),
    createChest: () => send("AdminOpen", adminPayload()),
    updateChest: (id, patch = {}) => {
      const chest = chests.find((item) => item.Id === Number(id));
      if (!chest) return false;
      Object.assign(chest, patch);
      // Broadcast magro, igual ChestUpdated real (só os campos de zona/mundo).
      send("ChestUpdated", {
        Id: chest.Id,
        Name: chest.Name,
        Coords: chest.Coords,
        Mode: chest.Mode,
        InteractionDistance: chest.InteractionDistance,
      });
      return true;
    },
    removeChest: (id) => {
      const chestId = Number(id);
      chests = chests.filter((chest) => chest.Id !== chestId);
      send("ChestRemoved", chestId);
    },
    reset: () => window.location.reload(),
  };

  setTimeout(() => {
    send("AdminOpen", adminPayload());
    console.log(
      [
        "%c[mock] chest pronto. Helpers disponíveis em window.nui:",
        "  nui.openAdmin()                  // abre a lista",
        "  nui.openAdmin(3)                 // abre um baú para edição",
        "  nui.createChest()                // abre um formulário novo",
        "  nui.closeAdmin()                 // fecha a interface",
        "  nui.updateChest(1, {Weight:800}) // simula ChestUpdated (magro)",
        "  nui.removeChest(2)               // simula ChestRemoved",
        "  nui.send('AdminOpen', payload)   // envia qualquer evento",
        "  nui.reset()                      // restaura o seed",
      ].join("\n"),
      "font-weight:bold",
    );
  }, 50);
}

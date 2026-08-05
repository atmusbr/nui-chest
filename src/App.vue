<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useVirtualList, useWindowSize } from "@vueuse/core";
import Empty from "@components/Empty.vue";
import Input from "@components/Input.vue";
import Dialog from "@components/Dialog.vue";
import Toasts from "@components/Toasts.vue";
import SearchInput from "@components/SearchInput.vue";
import ActionButton from "@components/ActionButton.vue";
import CheckSmall from "@icons/CheckSmall.vue";
import Creative from "@icons/Creative.vue";
import ChestIcon from "@icons/Chest.vue";
import Location from "@icons/Location.vue";
import Plus from "@icons/Plus.vue";
import Trash from "@icons/Trash.vue";
import fetchNui from "@utils/fetchNui";
import registerTheme from "@utils/registerTheme";
import { notify } from "@stores/notifications";
import { theme } from "@stores/theme";
import { useNuiEvent } from "@composables/useNuiEvent";
import { useKeyboard } from "@composables/useKeyboard";

const newForm = () => ({
  Id: null,
  Name: "",
  Coords: null,
  Mode: "2",
  InteractionDistance: 1.25,
  Weight: 500,
  Slots: 50,
  Webhook: "",
  Groups: [],
  Passports: [],
});

const isOpen = ref(false);
const editing = ref(false);
const chests = ref([]);
const modes = ref([]);
const selectedId = ref();
const chestSearch = ref("");
const groupSearch = ref("");
const passportSearch = ref("");
const passport = ref("");
const activeTab = ref("config");
const form = reactive(newForm());
const saving = ref(false);
const showAddUser = ref(false);
const addingUser = ref(false);
const showDelete = ref(false);
const formKey = ref(0);

const modeLabel = (value) =>
  modes.value.find((mode) => mode.Value === value)?.Label || value;

const filteredChests = computed(() => {
  const search = chestSearch.value.toLowerCase().trim();
  return chests.value.filter(
    (chest) =>
      !search ||
      chest.Name.toLowerCase().includes(search) ||
      String(chest.Id).includes(search),
  );
});

// Altura real de cada linha (4rem do botão + 0.5rem de respiro) em px, recalculada porque o
// root font-size deste projeto muda dinamicamente por media query (ver style.css) — um valor
// fixo em px descasa do layout real e faz o useVirtualList travar a rolagem antes do fim da
// lista (mesma técnica usada em inventory/Inventory.vue).
const rowHeight = ref(72);
const { width: winW } = useWindowSize();
watch(
  winW,
  () => {
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    rowHeight.value = 4.5 * root;
  },
  { immediate: true },
);

const {
  list: virtualChests,
  containerProps,
  wrapperProps,
  scrollTo,
} = useVirtualList(filteredChests, { itemHeight: () => rowHeight.value });

watch(chestSearch, () => scrollTo(0));
watch(activeTab, () => {
  passportSearch.value = "";
  groupSearch.value = "";
});

const groupName = (group) => theme.value.groups?.[group]?.Name || group;
const allGroups = computed(() =>
  Object.keys(theme.value.groups || {}).sort((a, b) =>
    groupName(a).toLowerCase().localeCompare(groupName(b).toLowerCase()),
  ),
);
const filteredGroups = computed(() => {
  const search = groupSearch.value.toLowerCase().trim();
  return allGroups.value.filter(
    (group) =>
      !search ||
      group.toLowerCase().includes(search) ||
      groupName(group).toLowerCase().includes(search),
  );
});
const filteredPassports = computed(() => {
  const search = passportSearch.value.toLowerCase().trim();
  return form.Passports.filter(
    (user) =>
      !search ||
      String(user.Passport).includes(search) ||
      user.Name.toLowerCase().includes(search),
  );
});
const tabs = computed(() => [
  { key: "config", label: "Configuração" },
  { key: "passports", label: "Usuários", count: form.Passports.length },
  { key: "groups", label: "Grupos", count: form.Groups.length },
]);

function upsertChest(chest, merge = false) {
  const index = chests.value.findIndex((item) => item.Id === chest.Id);
  if (index >= 0) {
    chests.value.splice(
      index,
      1,
      merge ? { ...chests.value[index], ...chest } : chest,
    );
  } else {
    chests.value.push(
      merge ? { Groups: [], Passports: [], ...chest } : chest,
    );
  }
  chests.value.sort((a, b) => a.Id - b.Id);
}

function setForm(value) {
  Object.assign(form, newForm(), value || {}, {
    Coords: value?.Coords ? { ...value.Coords } : null,
    Groups: [...(value?.Groups || [])],
    Passports: [...(value?.Passports || [])],
  });
  selectedId.value = value?.Id ?? undefined;
  editing.value = true;
  activeTab.value = "config";
  formKey.value++;
}

function cancel() {
  Object.assign(form, newForm());
  selectedId.value = undefined;
  editing.value = false;
  activeTab.value = "config";
}

async function selectZone() {
  await fetchNui("SelectChestZone", JSON.parse(JSON.stringify(form)));
}

async function save() {
  if (!form.Id && !form.Name.trim())
    return notify({
      type: "vermelho",
      title: "Atenção",
      text: "Informe o nome do baú.",
    });
  if (!form.Coords) {
    activeTab.value = "config";
    return notify({
      type: "vermelho",
      title: "Atenção",
      text: "Selecione a localização do baú no mapa.",
    });
  }

  saving.value = true;
  try {
    const response = await fetchNui(
      "SaveChest",
      JSON.parse(JSON.stringify(form)),
    );
    if (!response?.Success)
      return notify({
        type: "vermelho",
        title: "Atenção",
        text: response?.Message || "Não foi possível salvar.",
      });

    upsertChest(response.Chest);
    setForm(response.Chest);
    notify({ type: "verde", title: "Tudo certo", text: response.Message });
  } finally {
    saving.value = false;
  }
}

async function removeChest() {
  if (
    form.Id &&
    (await fetchNui("DeleteChest", {
      Id: form.Id,
    }))
  ) {
    chests.value = chests.value.filter((chest) => chest.Id !== form.Id);
    showDelete.value = false;
    cancel();
    notify({
      type: "verde",
      title: "Tudo certo",
      text: "Baú excluído.",
    });
  }
}

async function goToChest() {
  if (
    form.Id &&
    !(await fetchNui("GoToChest", {
      Id: form.Id,
    }))
  )
    notify({
      type: "vermelho",
      title: "Atenção",
      text: "Não foi possível localizar o baú.",
    });
}

function openAddUser() {
  passport.value = "";
  showAddUser.value = true;
}

async function addUser() {
  if (addingUser.value) return;
  const id = Number.parseInt(passport.value);
  if (!id || id < 1)
    return notify({
      type: "vermelho",
      title: "Atenção",
      text: "Digite um passaporte válido.",
    });
  if (form.Passports.some((user) => user.Passport === id)) {
    showAddUser.value = false;
    return notify({
      type: "amarelo",
      title: "Atenção",
      text: "Este usuário já foi adicionado.",
    });
  }

  addingUser.value = true;
  try {
    const user = await fetchNui("PlayerName", { Passport: id });
    if (!user)
      return notify({
        type: "vermelho",
        title: "Atenção",
        text: "Nenhum usuário encontrado com esse passaporte.",
      });
    form.Passports.push(user);
    showAddUser.value = false;
  } finally {
    addingUser.value = false;
  }
}

function toggleGroup(group) {
  const index = form.Groups.indexOf(group);
  if (index >= 0) form.Groups.splice(index, 1);
  else form.Groups.push(group);
}

useNuiEvent("AdminOpen", (payload) => {
  chests.value = payload.Chests || [];
  modes.value = payload.Modes || [];
  if (payload.Form) setForm(payload.Form);
  else if (chests.value.length) setForm(chests.value[0]);
  else cancel();
  isOpen.value = true;
});
useNuiEvent("AdminClose", () => {
  isOpen.value = false;
});
useNuiEvent("ChestUpdated", (chest) => {
  upsertChest(chest, true);
  if (selectedId.value === chest.Id) Object.assign(form, chest);
});
useNuiEvent("ChestRemoved", (id) => {
  chests.value = chests.value.filter((chest) => chest.Id !== id);
  if (selectedId.value === id) cancel();
});

useKeyboard("Escape", () => {
  if (!isOpen.value) return;
  if (showDelete.value) showDelete.value = false;
  else if (showAddUser.value) showAddUser.value = false;
  else {
    isOpen.value = false;
    fetchNui("AdminClose", {});
  }
});

onMounted(() =>
  registerTheme({
    main: {
      rgb: true,
      fromTo: true,
      hover: true,
      grayscaleCheck: true,
      default: "#5865f2",
    },
    mainText: { rgb: true, default: "#ffffff" },
    groups: { variable: "groups", default: {} },
  }),
);
</script>

<template>
  <div class="size-full flex items-center justify-center">
    <Transition name="fade">
      <div
        v-if="isOpen"
        class="absolute z-0 top-0 left-0 size-full bg-default pointer-events-none"
      >
        <div class="opacity-50">
          <Creative
            :class="[
              'absolute -top-[25rem] -left-[17.5rem] w-[50rem] h-[50rem] opacity-5',
              theme.grayscale ? 'text-white' : 'text-main',
            ]"
          />
          <div
            :class="[
              'absolute -top-[34.5rem] -left-[30rem] w-[60rem] h-[60rem] opacity-40',
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle',
            ]"
          />
          <Creative
            :class="[
              'absolute -top-[29.5rem] -left-[25rem] w-[50rem] h-[50rem]',
              theme.grayscale ? 'text-white opacity-50' : 'text-main',
            ]"
          />
          <div
            :class="[
              'absolute -top-[17.5rem] -left-[15.5rem] w-[60rem] h-[60rem] opacity-20',
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle',
            ]"
          />
          <Creative
            :class="[
              'absolute -bottom-[14.5rem] -right-[12rem] w-[50rem] h-[50rem] opacity-5',
              theme.grayscale ? 'text-white' : 'text-main',
            ]"
          />
          <div
            :class="[
              'absolute -bottom-[15rem] -right-[8.25rem] w-[46rem] h-[45rem] opacity-40',
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle',
            ]"
          />
          <Creative
            :class="[
              'absolute -bottom-[12.5rem] -right-[5.75rem] w-[36rem] h-[35rem]',
              theme.grayscale ? 'text-white opacity-50' : 'text-main',
            ]"
          />
          <div
            :class="[
              'absolute -bottom-[20.5rem] -right-[17.5rem] w-[60rem] h-[60rem] opacity-20',
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle',
            ]"
          />
        </div>
      </div>
    </Transition>

    <Transition name="zoom">
      <div
        v-if="isOpen"
        class="relative w-[87rem] h-[51rem] rounded-2xl p-10 flex items-stretch gap-10 bg-from/90 ring-1 ring-white/10"
      >
        <div class="w-80 min-w-80 flex flex-col gap-4">
          <div class="flex items-center gap-4">
            <div
              :class="[
                'size-11 min-w-11 rounded-lg flex items-center justify-center ring-1',
                theme.grayscale
                  ? 'bg-white/10 text-white ring-white/20'
                  : 'bg-main/10 text-main ring-main/20',
              ]"
            >
              <ChestIcon class="size-5" />
            </div>
            <div>
              <h1 class="text-lg font-bold leading-4">BAÚS</h1>
              <span class="text-xs text-white/40 font-bold leading-4">
                GERENCIAMENTO DE BAÚS
              </span>
            </div>
          </div>

          <SearchInput v-model="chestSearch" placeholder="Buscar..." />
          <div
            v-bind="containerProps"
            class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide"
          >
            <Empty
              v-if="filteredChests.length === 0"
              text="Tente outra busca ou crie um novo."
            />
            <div v-else v-bind="wrapperProps">
              <div
                v-for="{ data: chest } in virtualChests"
                :key="chest.Id"
                class="h-[4.5rem] pb-2 box-border"
              >
                <button
                  :class="[
                    'size-full flex items-center gap-2 px-4 rounded-md text-left ring-1 transition',
                    selectedId === chest.Id
                      ? theme.grayscale
                        ? 'bg-white text-from'
                        : 'bg-main text-mainText'
                      : 'bg-white/5 ring-white/10 hover:bg-white/10',
                  ]"
                  :disabled="selectedId === chest.Id"
                  @click="setForm(chest)"
                >
                  <span class="min-w-0 flex flex-col gap-0.5">
                    <p class="truncate">{{ chest.Name }}</p>
                    <p class="text-xs opacity-50">
                      #{{ String(chest.Id).padStart(3, "0") }}
                    </p>
                  </span>
                  <span
                    class="ml-auto max-w-[7rem] truncate text-[0.65rem] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-white/10 opacity-70"
                  >
                    {{ modeLabel(chest.Mode) }}
                  </span>
                </button>
              </div>
            </div>
          </div>
          <button
            :class="[
              'w-full rounded-md flex items-center justify-center gap-2 transition-colors text-sm font-bold p-3',
              theme.grayscale
                ? 'bg-white text-from hover:bg-neutral-300'
                : 'bg-main text-mainText hover:bg-mainHover',
            ]"
            @click="setForm()"
          >
            <Plus class="size-4 min-w-4" />
            <span>Adicionar</span>
          </button>
        </div>

        <section class="flex-1 flex flex-col overflow-hidden">
          <Transition name="fade-fast" mode="out-in">
            <div
              v-if="editing"
              :key="formKey"
              class="stagger flex-1 flex flex-col gap-4 overflow-hidden"
            >
              <div class="flex items-start justify-between gap-4">
                <div class="space-y-1">
                  <span
                    :class="[
                      'text-xs uppercase tracking-widest font-bold',
                      theme.grayscale ? 'text-white/40' : 'text-main',
                    ]"
                  >
                    {{
                      form.Id
                        ? `BAÚ #${String(form.Id).padStart(3, "0")}`
                        : "NOVA CONFIGURAÇÃO"
                    }}
                  </span>
                  <h2 class="text-2xl font-semibold">
                    {{ form.Id ? form.Name || "Editar baú" : "Criar baú" }}
                  </h2>
                  <p class="text-white/40 text-sm">
                    {{
                      form.Id
                        ? "Atualize a zona, o comportamento e os acessos deste baú."
                        : "Defina o baú, a zona e quem poderá acessá-lo."
                    }}
                  </p>
                </div>
              </div>

              <nav class="flex-none flex gap-6 border-b border-white/5">
                <button
                  v-for="tab in tabs"
                  :key="tab.key"
                  :class="[
                    'relative flex items-center gap-2 py-3 text-sm font-bold transition-colors',
                    activeTab === tab.key
                      ? 'text-white'
                      : 'text-white/40 hover:text-white/70',
                  ]"
                  @click="activeTab = tab.key"
                >
                  {{ tab.label }}
                  <b
                    v-if="tab.count !== undefined"
                    class="min-w-5 px-1.5 py-0.5 rounded-full bg-white/5 text-xs text-white/50"
                  >
                    {{ tab.count }}
                  </b>
                  <span
                    v-if="activeTab === tab.key"
                    :class="[
                      'absolute left-0 right-0 -bottom-px h-0.5',
                      theme.grayscale ? 'bg-white' : 'bg-main',
                    ]"
                  />
                </button>
              </nav>

              <div class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide">
                <div v-if="activeTab === 'config'" class="stagger space-y-6">
                  <div class="space-y-2">
                    <Input
                      v-model="form.Name"
                      label="Nome do baú"
                      :max="80"
                      :disabled="!!form.Id"
                      placeholder="Ex.: Baú da delegacia"
                    />
                    <small v-if="form.Id" class="block text-white/40 text-xs">
                      O nome não pode ser alterado depois de criado.
                    </small>
                  </div>

                  <div class="relative">
                    <div
                      :class="[
                        'relative rounded-md bg-white/[0.025] ring-1 ring-white/5 transition',
                        theme.grayscale
                          ? 'focus-within:ring-white'
                          : 'focus-within:ring-main',
                      ]"
                    >
                      <label
                        class="absolute top-3 left-5 text-white/50 text-xs pointer-events-none"
                      >
                        Modo
                      </label>
                      <select
                        v-model="form.Mode"
                        class="w-full pt-7 pb-3 px-5 bg-transparent cursor-pointer appearance-none"
                      >
                        <option
                          v-for="mode in modes"
                          :key="mode.Value"
                          :value="mode.Value"
                          class="bg-from text-white"
                        >
                          {{ mode.Label }}
                        </option>
                      </select>
                    </div>
                  </div>

                  <Input
                    v-model="form.InteractionDistance"
                    label="Distância de interação"
                    number
                    step="0.05"
                  />

                  <div
                    class="flex items-center justify-between gap-4 border-b border-white/10 pb-2"
                  >
                    <p class="text-lg font-semibold text-white/50">Zona</p>
                    <button
                      type="button"
                      :class="[
                        'py-2 px-4 rounded-md flex items-center gap-2 text-sm font-bold ring-1 transition-colors',
                        theme.grayscale
                          ? 'text-white bg-white/10 ring-white/20 hover:bg-white hover:text-from'
                          : 'text-main bg-main/10 ring-main/20 hover:bg-main hover:text-mainText',
                      ]"
                      @click="selectZone"
                    >
                      <Location class="size-4 min-w-4" />
                      <span>
                        {{
                          form.Coords
                            ? "Reposicionar no mapa"
                            : "Selecionar no mapa"
                        }}
                      </span>
                    </button>
                  </div>
                  <div
                    class="flex items-center gap-2 py-3 px-5 rounded-md ring-1 ring-white/5 bg-white/5"
                  >
                    <span class="text-sm text-white/70">
                      <template v-if="form.Coords">
                        {{ Number(form.Coords.x).toFixed(2) }},
                        {{ Number(form.Coords.y).toFixed(2) }},
                        {{ Number(form.Coords.z).toFixed(2) }}
                      </template>
                      <template v-else>
                        <span class="text-white/40">Zona não definida.</span>
                      </template>
                    </span>
                  </div>

                  <div class="grid grid-cols-2 gap-3">
                    <Input
                      v-model="form.Weight"
                      label="Peso máximo"
                      number
                      step="1"
                    />
                    <Input
                      v-model="form.Slots"
                      label="Slots"
                      number
                      step="1"
                    />
                  </div>

                  <Input
                    v-model="form.Webhook"
                    label="Webhook (Discord, opcional)"
                    :max="255"
                    placeholder="https://discord.com/api/webhooks/..."
                  />
                </div>

                <div
                  v-else-if="activeTab === 'passports'"
                  class="stagger flex flex-col gap-5 size-full"
                >
                  <div class="w-full flex items-center gap-2">
                    <div class="flex-1">
                      <SearchInput
                        v-model="passportSearch"
                        placeholder="Buscar por nome ou passaporte..."
                      />
                    </div>
                    <ActionButton
                      type="primary"
                      size="md"
                      :icon="Plus"
                      tooltip="Adicionar usuário"
                      @click="openAddUser"
                    />
                  </div>
                  <div
                    v-if="filteredPassports.length"
                    class="flex-1 grid grid-cols-3 auto-rows-min gap-2"
                  >
                    <div
                      v-for="user in filteredPassports"
                      :key="user.Passport"
                      class="flex items-center gap-2 py-3 px-5 rounded-md ring-1 ring-white/5 bg-white/5"
                    >
                      <span
                        :class="[
                          'size-6 min-w-6 rounded flex items-center justify-center text-xs font-extrabold',
                          theme.grayscale
                            ? 'text-white bg-white/10'
                            : 'text-main bg-main/10',
                        ]"
                      >
                        #
                      </span>
                      <div class="min-w-0">
                        <p class="text-sm font-semibold truncate">
                          {{ user.Name }}
                        </p>
                        <p class="text-xs text-white/40 truncate">
                          {{ user.Passport }}
                        </p>
                      </div>
                      <ActionButton
                        type="destroy"
                        class="ml-auto"
                        @click="
                          form.Passports = form.Passports.filter(
                            (item) => item.Passport !== user.Passport,
                          )
                        "
                      />
                    </div>
                  </div>
                  <Empty
                    v-else
                    class="flex-1"
                    :text="
                      form.Passports.length
                        ? 'Nenhum usuário encontrado na busca.'
                        : 'O acesso ainda pode ser concedido por grupo.'
                    "
                  />
                </div>

                <div v-else class="stagger space-y-5">
                  <p class="text-xs text-white/40">
                    O primeiro grupo selecionado também define o departamento
                    usado nas telas de Webhooks (Painel/EMS/MDT) e o nível de
                    bloqueio do baú durante assaltos.
                  </p>
                  <SearchInput
                    v-model="groupSearch"
                    placeholder="Buscar grupo..."
                  />
                  <div class="grid grid-cols-3 gap-2">
                    <div
                      v-for="group in filteredGroups"
                      :key="group"
                      :class="[
                        'flex items-center gap-2.5 py-3 px-5 rounded-md ring-1 cursor-pointer transition-colors',
                        form.Groups.includes(group)
                          ? theme.grayscale
                            ? 'ring-white/25 bg-white/10'
                            : 'ring-main/25 bg-main/5'
                          : 'ring-white/5 bg-white/5 hover:bg-white/10',
                      ]"
                      @click="toggleGroup(group)"
                    >
                      <span
                        :class="[
                          'size-7 min-w-7 rounded flex items-center justify-center text-xs font-extrabold',
                          form.Groups.includes(group)
                            ? theme.grayscale
                              ? 'text-white bg-white/10'
                              : 'text-main bg-main/10'
                            : 'text-white/50 bg-white/5',
                        ]"
                      >
                        {{
                          form.Groups.indexOf(group) === 0
                            ? "1º"
                            : groupName(group)
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((word) => word[0])
                                .join("")
                                .toUpperCase()
                        }}
                      </span>
                      <span class="min-w-0 flex flex-col gap-0.5">
                        <strong class="text-sm truncate block">
                          {{ groupName(group) }}
                        </strong>
                        <small class="text-xs text-white/40 truncate block">
                          {{ group }}
                        </small>
                      </span>
                      <div
                        :class="[
                          'ml-auto size-5 min-w-5 flex items-center justify-center ring-1 rounded-md transition',
                          form.Groups.includes(group)
                            ? theme.grayscale
                              ? 'bg-white text-from'
                              : 'bg-main text-mainText'
                            : 'ring-white/10 bg-white/5',
                        ]"
                      >
                        <CheckSmall
                          :class="[
                            'size-3.5 transition-opacity',
                            { 'opacity-0': !form.Groups.includes(group) },
                          ]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <button
                    v-if="form.Id"
                    type="button"
                    class="py-3 px-4 rounded-md flex items-center gap-2 text-sm font-bold text-red-500 bg-red-500/10 ring-1 ring-red-500/20 hover:bg-red-500 hover:text-white transition-colors"
                    @click="showDelete = true"
                  >
                    <Trash class="size-4 min-w-4" />
                    <span>Excluir</span>
                  </button>
                  <button
                    v-if="form.Id"
                    type="button"
                    :class="[
                      'py-3 px-4 rounded-md flex items-center gap-2 text-sm font-bold ring-1 transition-colors',
                      theme.grayscale
                        ? 'text-white bg-white/10 ring-white/20 hover:bg-white hover:text-from'
                        : 'text-main bg-main/10 ring-main/20 hover:bg-main hover:text-mainText',
                    ]"
                    @click="goToChest"
                  >
                    <Location class="size-4 min-w-4" />
                    <span>Ir até o local</span>
                  </button>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    class="py-3 px-4 rounded-md flex items-center gap-2 text-sm font-bold ring-1 transition-colors text-white/50 bg-white/5 ring-white/10 hover:bg-white/10 hover:text-white/75"
                    @click="cancel"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    :class="[
                      'py-3 px-4 rounded-md flex items-center gap-2 text-sm font-bold transition disabled:opacity-50',
                      theme.grayscale
                        ? 'bg-white text-from hover:bg-neutral-300'
                        : 'bg-main text-mainText hover:bg-mainHover',
                    ]"
                    :disabled="saving"
                    @click="save"
                  >
                    {{ saving ? "Salvando" : "Salvar" }}
                  </button>
                </div>
              </div>
            </div>

            <div v-else class="flex-1">
              <Empty
                class="stagger"
                text="Selecione um baú na lista para editar ou crie uma nova configuração."
              >
                <button
                  :class="[
                    'rounded-md flex items-center justify-center gap-2 transition-colors text-sm font-bold py-2 px-4',
                    theme.grayscale
                      ? 'bg-white text-from hover:bg-neutral-300'
                      : 'bg-main text-mainText hover:bg-mainHover',
                  ]"
                  @click="setForm()"
                >
                  <Plus class="size-4 min-w-4" />
                  <span>Adicionar</span>
                </button>
              </Empty>
            </div>
          </Transition>
        </section>
      </div>
    </Transition>

    <Dialog
      :show="showDelete"
      title="Excluir baú"
      :icon="Trash"
      confirm-text="Excluir"
      @close="showDelete = false"
      @confirm="removeChest"
    >
      <p class="text-sm text-white/60 text-center">
        Excluir “{{ form.Name }}”? O baú deixará de existir imediatamente
        para todos os jogadores. Essa ação não pode ser desfeita.
      </p>
    </Dialog>

    <Dialog
      :show="showAddUser"
      title="Adicionar usuário"
      :icon="Plus"
      confirm-text="Adicionar"
      :loading="addingUser"
      @close="showAddUser = false"
      @confirm="addUser"
    >
      <div class="space-y-3">
        <p class="text-sm text-white/60 text-center">
          Digite o passaporte do usuário que terá acesso individual a este
          baú.
        </p>
        <Input
          v-model="passport"
          label="Passaporte (ID)"
          number
          @keydown.enter.prevent="addUser"
        />
      </div>
    </Dialog>
    <Toasts />
  </div>
</template>

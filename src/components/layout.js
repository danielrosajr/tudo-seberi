import { Icon } from './icons.js';
import { navigation } from '../data/navigation.js';
export const AppNav = {
  components: { Icon },
  props: ['page'],
  data: () => ({ navigation }),
  template: `
<nav aria-label="Principal">
 <a v-for="[path,icon,label] in navigation" :key="path" :href="'#/'+path" :aria-current="page===path?'page':null">
 <Icon :name="icon"/>{{label}}</a>
</nav>`,
};
export const SearchBar = {
  components: { Icon },
  props: ['modelValue', 'suggestions'],
  emits: ['update:modelValue', 'search'],
  template: `
<form role="search" @submit.prevent="$emit('search')">
 <Icon name="search"/>
 <input type="search" aria-label="Pesquisar no guia" placeholder="O que procura?" list="suggestions"
 :value="modelValue" @input="$emit('update:modelValue',$event.target.value)">
 <datalist id="suggestions"><option v-for="s in suggestions" :key="s" :value="s"/></datalist>
 <button class="primary">Buscar</button>
</form>`,
};

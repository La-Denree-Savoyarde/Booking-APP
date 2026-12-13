<script setup lang="ts">
import { inject, computed, nextTick, onDeactivated, onActivated, onUnmounted, ref } from 'vue'
import PeriodPicker from '../components/PeriodPicker.vue'
import '../adminForms.css'
import { bookingApi, type Closure, type PublicSchedule } from '../bookingApi'
import { hasOverlap, intervalsForDay as forDay, mergeWeek, overlappingClosures, scheduleForDate, type Interval, type ScheduleDraft } from '../schedule'

const offline = inject('offline', ref(false))
const props = defineProps<{admin:boolean; scheduleError:string}>()
const emit = defineEmits<{reload:[]}>()
const schedule = defineModel<PublicSchedule>('schedule')
const drafts = defineModel<ScheduleDraft[]>('drafts',{required:true})
const names=['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi']
const week=[1,2,3,4,5,6,0]
const paris=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'})
const today=ref(paris.format(new Date()))
let timer:number
function syncDay() {
  window.clearTimeout(timer)
  if (document.hidden) return
  today.value = paris.format(new Date())
  timer = window.setTimeout(syncDay, 60_000 - Date.now() % 60_000)
}
function pauseClock() {
  document.removeEventListener('visibilitychange', syncDay)
  window.clearTimeout(timer)
}
onActivated(() => { document.addEventListener('visibilitychange', syncDay); syncDay() })
onDeactivated(pauseClock)
onUnmounted(pauseClock)
onDeactivated(()=>dialog.value?.close())
const format=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const text=(slots:Interval[])=>slots.map(s=>s.from+' – '+s.to).join('\n') || 'Fermé'
const published=computed(()=>scheduleForDate(today.value,[],schedule.value))
const closures=computed(()=>(schedule.value?.upcoming_closures??[]).filter(c=>c.end_date>=today.value))
const dialog=ref<HTMLDialogElement>()
const editNumber=ref(0)
const mode=ref<'weekly'|'closure'|'season'>('weekly')
const day=ref(1), selected=ref<number[]>([])
const open=ref(true), slots=ref<Interval[]>([])
const start=ref(''),end=ref(''),reason=ref(''),draftId=ref<number>()
const busy=ref(false),error=ref(''),notice=ref('')
let baseline:PublicSchedule|undefined
const empty=()=>({from:'',to:''})
const weekly=computed(()=>mode.value==='weekly')
const season=computed(()=>mode.value==='season')
const targets=computed(()=>week.filter(d=>(weekly.value && d===day.value)||selected.value.includes(d)))
const weeklyChanges = computed(() => {
  const next = open.value ? [...slots.value].sort((a, b) => a.from.localeCompare(b.from)) : []
  return targets.value.map(day => ({
    day, before: text(forDay(baseline, day)), after: text(next),
  })).filter(change => change.before !== change.after)
})
const title=computed(()=>weekly.value?'Le '+names[day.value].toLowerCase():season.value?'Horaires temporaires':'Fermeture exceptionnelle')
const invalid=computed(()=>{
  if(!weekly.value && (!start.value || !end.value || end.value<start.value)) return 'Choisissez une fin égale ou postérieure au début.'
  if(season.value && !targets.value.length) return 'Choisissez au moins un jour.'
  if(mode.value!=='closure' && open.value && (!slots.value.length || slots.value.some(s=>!s.from || !s.to || s.to<=s.from))) return 'Chaque service doit avoir une heure de fermeture après son ouverture, le même jour.'
  return ''
})
const warning=computed(()=>{
  const messages:string[]=[]
  if(mode.value!=='closure' && open.value && hasOverlap(slots.value)) messages.push('Des services se chevauchent.')
  if(!weekly.value){
    if(end.value && end.value<today.value) messages.push('Cette période est passée. Le site ne la montrera plus.')
    if(overlappingClosures(start.value,end.value,closures.value).length) messages.push('Une fermeture existe déjà sur cette période.')
    if(season.value && drafts.value.some(d=>d.id!==draftId.value && d.startsOn<=end.value && start.value<=d.endsOn && targets.value.some(t=>d.weekdays.includes(t)))) messages.push('Une autre simulation couvre ces jours.')
  }
  return messages.join(' ')
})
async function edit(kind:typeof mode.value,d=1,draft?:ScheduleDraft){
  if(!props.admin || busy.value)return
  baseline=schedule.value
  editNumber.value++
  mode.value=kind
  day.value=d
  draftId.value=draft?.id
  selected.value=kind==='season'?[...(draft?.weekdays??week)]:[]
  start.value=draft?.startsOn??today.value
  end.value=draft?.endsOn??today.value
  reason.value=draft?.name??''
  slots.value=draft?draft.intervals.map(s=>({...s})):kind==='weekly'?forDay(schedule.value,d):[]
  open.value=draft?draft.status==='open':kind!=='weekly'||!!slots.value.length
  if(!slots.value.length)slots.value=[empty()]
  error.value=notice.value=''
  await nextTick()
  dialog.value?.showModal()
}
async function run(action:()=>Promise<string>){
  if(busy.value)return
  busy.value=true
  error.value=notice.value=''
  try{notice.value=await action();dialog.value?.close()}
  catch(cause){error.value=cause instanceof Error?cause.message:'Enregistrement impossible. Réessayez.'}
  finally{busy.value=false}
}
function save(){
  if(!props.admin||invalid.value||!schedule.value||(weekly.value && !weeklyChanges.value.length))return
  const intervals=open.value?slots.value.map(s=>({...s})):[]
  void run(async()=>{
    if(weekly.value){
      // L’API remplace la semaine entière. Préserver les autres jours modifiés depuis l’ouverture.
      const latest=await bookingApi.schedule()
      schedule.value=latest
      if(!baseline)throw new Error('Rechargez les horaires avant de publier.')
      const changedDays = weeklyChanges.value.map(change => change.day)
      const next=mergeWeek(baseline,latest,changedDays,intervals)
      const result=await bookingApi.saveHours(next)
      // Le PUT ne renvoie pas les services recalculés par le serveur.
      const services = latest.services_by_day && { ...latest.services_by_day }
      if (services) for (const day of changedDays) services[day] = []
      schedule.value={...latest,weekly_hours:result.slots,services_by_day:services}
      if (services) emit('reload')
      return 'Horaires publiés pour '+changedDays.map(d=>names[d].toLowerCase()).join(', ')+'.'
    }
    if(season.value){
      const draft:ScheduleDraft={id:draftId.value??Date.now(),name:reason.value.trim()||'Horaires temporaires',startsOn:start.value,endsOn:end.value,weekdays:[...targets.value],status:open.value?'open':'closed',intervals,evening:intervals.some(s=>s.to>'19:00')}
      drafts.value=[...drafts.value.filter(d=>d.id!==draft.id),draft]
      return 'Simulation conservée jusqu’à la déconnexion ou au rechargement. Le site est inchangé.'
    }
    const closure=await bookingApi.createClosure({start_date:start.value,end_date:end.value,reason:reason.value.trim()})
    if(schedule.value)schedule.value={...schedule.value,upcoming_closures:[...schedule.value.upcoming_closures,closure].sort((a,b)=>a.start_date.localeCompare(b.start_date))}
    return 'Fermeture publiée du '+format(closure.start_date)+' au '+format(closure.end_date)+' inclus.'
  })
}
function remove(c:Closure){
  if(!props.admin||!window.confirm('Retirer du site la fermeture du '+format(c.start_date)+' au '+format(c.end_date)+' ?'))return
  void run(async()=>{
    await bookingApi.deleteClosure(c.id)
    if(schedule.value)schedule.value={...schedule.value,upcoming_closures:schedule.value.upcoming_closures.filter(x=>x.id!==c.id)}
    return 'Fermeture retirée du site.'
  })
}
function removeDraft(){
  drafts.value=drafts.value.filter(d=>d.id!==draftId.value)
  dialog.value?.close()
  notice.value='Simulation supprimée.'
}
</script>

<template>
<section class="admin">
  <div class="row"><h1>Mes horaires</h1><button class="plain" :disabled="busy" @click="$emit('reload')">Actualiser</button></div>
  <p v-if="scheduleError" role="alert">{{ scheduleError }}</p>
  <p v-if="error" role="alert">{{ error }}</p>
  <p v-if="notice" class="note" role="status">{{ notice }}</p>
  <p v-if="!schedule && !scheduleError" role="status">Chargement des horaires…</p>
  <template v-if="schedule">
    <div class="note"><small>Sur le site aujourd’hui · {{ format(today) }}</small>
      <strong class="times today">{{ text(published.intervals) }}</strong>
      <small v-for="c in closures.filter(c=>c.start_date<=today)" :key="c.id">{{ c.reason || 'Fermeture exceptionnelle' }}</small>
    </div>
    <h3>Semaine publiée sur le site</h3>
    <small v-if="!admin">Consultation uniquement</small>
    <div class="box">
      <component :is="admin?'button':'div'" v-for="d in week" :key="d" class="line row" :disabled="admin && (busy || offline)" @click="edit('weekly',d)">
        <strong class="grow">{{ names[d] }}</strong><span class="times">{{ text(forDay(schedule,d)) }}</span>
        <span v-if="admin" class="edit">Modifier</span>
      </component>
    </div>
    <template v-if="admin">
      <h3>Pour quelques jours ou une saison</h3>
      <button class="wide" :disabled="busy || offline" @click="edit('closure')">Fermer pour un jour ou des congés</button>
      <button class="wide" :disabled="busy" @click="edit('season')">Simuler d’autres horaires sur une période</button>
      <small>Les horaires saisonniers ne sont pas encore publiables sur le site.</small>
    </template>
    <h3>Fermetures publiées</h3>
    <p v-if="!closures.length">Aucune fermeture prévue.</p>
    <div v-else class="box">
      <div v-for="c in closures" :key="c.id" class="line row closure">
        <div class="grow">{{ c.reason || 'Fermeture' }}<small>{{ format(c.start_date) }} au {{ format(c.end_date) }} inclus</small></div>
        <button v-if="admin" class="danger" :disabled="busy || offline" @click="remove(c)">Retirer</button>
      </div>
    </div>
    <template v-if="admin && drafts.length">
      <h3>Simulations · non publiées</h3>
      <button v-for="d in drafts" :key="d.id" class="wide grow" @click="edit('season',1,d)">
        {{ d.name }} · {{ format(d.startsOn) }} au {{ format(d.endsOn) }}
        <small>{{ d.weekdays.map(i=>names[i]).join(', ') }}</small>
        <span class="times">{{ text(d.intervals) }}</span> · Modifier
      </button>
    </template>
  </template>
  <dialog v-if="admin" ref="dialog" aria-labelledby="hours-title" @cancel="busy && $event.preventDefault()">
    <div class="row"><h2 id="hours-title">{{ title }}</h2><button :disabled="busy" @click="dialog?.close()">Fermer</button></div>
    <form @submit.prevent="save">
      <fieldset :disabled="busy || (offline && !season)">
        <small v-if="weekly">Chaque semaine, sauf fermeture exceptionnelle.</small>
        <template v-else>
          <p v-if="season" class="warning">Simulation uniquement. Ces horaires disparaîtront au rechargement ou à la déconnexion.</p>
          <PeriodPicker :key="editNumber" v-model:start="start" v-model:end="end"/>
          <label>{{ season?'Nom de la période (facultatif)':'Motif affiché sur le site (facultatif)' }}<input v-model="reason" maxlength="255"></label>
        </template>
        <template v-if="mode!=='closure'">
          <template v-if="season"><h3>Quels jours ?</h3>
            <label v-for="d in week" :key="d" class="check"><input v-model="selected" type="checkbox" :value="d">{{ names[d] }}</label>
          </template>
          <div class="row">
            <button type="button" class="choice" :class="{primary:open}" :aria-pressed="open" @click="open=true">Ouvert</button>
            <button type="button" class="choice" :class="{primary:!open}" :aria-pressed="!open" @click="open=false">Fermé</button>
          </div>
          <template v-if="open">
            <div v-for="(s,i) in slots" :key="i" class="row">
              <label class="grow">Ouverture<input v-model="s.from" type="time" required></label>
              <label class="grow">Fermeture<input v-model="s.to" type="time" required></label>
              <button v-if="slots.length>1" type="button" class="plain" :aria-label="'Retirer le service '+(i+1)" @click="slots.splice(i,1)">✕</button>
            </div>
            <button type="button" class="wide" @click="slots.push(empty())">+ Ajouter un autre service</button>
          </template>
          <details v-if="weekly" :key="day"><summary>Appliquer aussi à d’autres jours</summary>
            <label v-for="d in week.filter(n=>n!==day)" :key="d" class="check"><input v-model="selected" type="checkbox" :value="d">{{ names[d] }}</label>
          </details>
          <div v-if="season" class="note"><b>{{ targets.map(d=>names[d]).join(', ') }}</b> · simulation
            <div class="times">{{ open?text(slots):'Fermé' }}</div>
          </div>
        </template>
        <p v-if="mode === 'closure' && !invalid && start && end" class="warning" role="status">
          Le restaurant apparaîtra fermé du {{ format(start) }} au {{ format(end) }} inclus.
          {{ reason.trim() ? 'Motif public · ' + reason : 'Aucun motif ne sera affiché.' }}
        </p>
        <p v-if="warning" class="warning">{{ warning }} Vous pouvez continuer.</p>
        <p v-if="invalid" role="status">{{ invalid }}</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <div v-if="weekly && !invalid" class="note">
          <strong>{{ weeklyChanges.length ? 'Changements à publier' : 'Aucun horaire modifié' }}</strong>
          <p v-for="change in weeklyChanges" :key="change.day">
            <b>{{ names[change.day] }}</b> · {{ change.before }} → {{ change.after }}
          </p>
        </div>
        <button class="primary wide" :disabled="!!invalid || (weekly && !weeklyChanges.length)">{{ busy?'Enregistrement…':weekly?'Publier ces horaires':season?'Garder la simulation':'Publier la fermeture' }}</button>
        <button v-if="season && draftId" type="button" class="danger wide" @click="removeDraft">Supprimer la simulation</button>
      </fieldset>
    </form>
  </dialog>
</section>
</template>
<style scoped>
.times { white-space:pre-line; font-variant-numeric:tabular-nums; font-weight:500 }
.today { display:block; margin-top:.3rem; font-size:1.2rem }
.edit { text-decoration:underline; color:#105949; font-size:.84rem }
.choice { flex:1; margin-top:.75rem }
.admin input[type=time] { padding:.35rem }
.closure { border-inline-start: 4px solid #99451b; padding-left: .75rem; }
.admin summary { padding-block: .75rem; }
</style>

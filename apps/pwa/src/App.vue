<script setup lang="ts">
import { IonApp, IonContent, IonPage } from '@ionic/vue'
import { nextTick, ref } from 'vue'
import { summarizeService } from '@booking/business'
import { demoService, demoServiceTimes } from './demo'
import ReservationCalendar from './ReservationCalendar.vue'
import MenuAdmin from './MenuAdmin.vue'
import ScheduleAdmin from './ScheduleAdmin.vue'
import LoginAdmin from './LoginAdmin.vue'

const { pending, committedCovers, heldCovers } = summarizeService(demoService.reservations)
const services = demoServiceTimes.map(time => ({
  time,
  ...summarizeService(demoService.reservations.filter(reservation => reservation.time === time)),
}))
const views = {
  dashboard: 'Vue d’ensemble',
  calendar: 'Réservations',
  menu: 'Carte',
  schedule: 'Horaires et saisons',
  login: 'Connexion',
}
const view = ref<keyof typeof views>('dashboard')
const day = ref(demoService.day)
const filter = ref<'all' | 'pending' | 'confirmed'>('all')
const heading = ref<HTMLHeadingElement>()

async function navigate(next: typeof view.value) {
  view.value = next
  await nextTick()
  heading.value?.focus()
}

function openPendingRequests() {
  day.value = demoService.day
  filter.value = 'pending'
  void navigate('calendar')
}
</script>

<template>
  <IonApp>
    <IonPage>
      <IonContent>
        <header class="top">
          <div class="inner">
            <span class="monogram" aria-hidden="true">LD</span>
            <strong>La Denrée Savoyarde</strong>
            <span v-if="view === 'dashboard' || view === 'calendar'" class="label">Données fictives</span>
          </div>
        </header>

        <nav class="inner navigation" aria-label="Navigation du panel">
          <button
            v-for="(label, id) in views" :key="id" type="button"
            :aria-current="view === id ? 'page' : undefined" @click="navigate(id)"
          >{{ label }}</button>
        </nav>

        <main class="inner">
          <p v-if="view === 'dashboard'" class="date">{{ demoService.date }}</p>
          <h1 ref="heading" tabindex="-1">{{ views[view] }}</h1>
          <ReservationCalendar v-if="view === 'calendar'" v-model:day="day" v-model:filter="filter" />
          <MenuAdmin v-else-if="view === 'menu'" />
          <LoginAdmin v-else-if="view === 'login'" />
          <KeepAlive>
            <ScheduleAdmin v-if="view === 'schedule'" />
          </KeepAlive>
          <template v-if="view === 'dashboard'">
          <dl class="stats" aria-label="Indicateurs du service">
            <div><dt>À valider</dt><dd>{{ pending.length }}</dd></div>
            <div><dt>Couverts confirmés</dt><dd>{{ committedCovers }}</dd></div>
            <div><dt>Couverts bloqués en attente</dt><dd>{{ heldCovers }}</dd></div>
          </dl>
          <div class="columns">
            <section aria-labelledby="requests-title">
              <h2 id="requests-title">Demandes à traiter</h2>
              <ul>
                <li v-for="request in pending" :key="request.guest + request.time">
                  <strong>{{ request.guest }}</strong>
                  <span>{{ request.time }} · {{ request.guests }} pers.</span>
                </li>
              </ul>
              <button class="action" type="button" @click="openPendingRequests">Voir les demandes dans le calendrier</button>
            </section>
            <section aria-labelledby="capacity-title">
              <h2 id="capacity-title">Couverts par service</h2>
              <ul>
                <li v-for="service in services" :key="service.time">
                  <strong>{{ service.time }}</strong>
                  <span>{{ service.committedCovers }} confirmés · {{ service.heldCovers }} bloqués en attente</span>
                </li>
              </ul>
            </section>
          </div>
          </template>
        </main>
      </IonContent>
    </IonPage>
  </IonApp>
</template>

<style scoped>
ion-content { --background: #f4f6f5; --color: #152e35; }
.inner { width: min(100% - 2rem, 68rem); margin-inline: auto; }
.top { background: #132f39; color: white; }
.top .inner { display: flex; align-items: center; flex-wrap: wrap; gap: .75rem; padding-block: 1rem; }
.monogram { background: #a1edd3; color: #153e3d; border-radius: .65rem; padding: .55rem; font-weight: bold; }
.label { margin-inline-start: auto; border-radius: 1rem; background: #ffebc7; color: #594017; padding: .3rem .7rem; font-size: .8rem; }
main { padding-block: 2rem; }
.navigation { display: flex; flex-wrap: wrap; gap: .5rem; padding-block: .75rem; border-bottom: 1px solid #dae3e2; }
.navigation button, .action { min-height: 44px; border: 1px solid #aabfbd; border-radius: .55rem; padding: .45rem .65rem; color: inherit; background: white; cursor: pointer; }
.navigation button[aria-current="page"] { background: #006961; color: white; border-color: #006961; }
button:focus-visible { outline: 3px solid #a75c15; outline-offset: 2px; }
.date { color: #006961; margin-block: 0 .4rem; }
h1 { margin-block: 0 1.5rem; font-weight: 700; font-size: clamp(1.75rem, 4vw, 2.5rem); }
h2 { margin-block: 0 1rem; font-size: 1.15rem; font-weight: 700; }
.stats, .columns { display: grid; gap: 1rem; }
.stats { grid-template-columns: repeat(3, minmax(0, 1fr)); margin-bottom: 1rem; }
.columns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.stats div, section { border: 1px solid #dae3e2; background: white; border-radius: 1rem; padding: 1rem; }
.stats div:first-child { background: #143e46; color: white; }
dt { font-size: .875rem; }
dd { margin: .25rem 0 0; font-size: 1.85rem; font-weight: 700; }
ul { padding: 0; margin: 0; list-style: none; }
li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem; padding: .75rem 0; border-top: 1px solid #dae3e2; }
@media (max-width: 620px) {
  .columns { grid-template-columns: 1fr; }
  .stats { gap: .4rem; }
  .stats div { padding: .65rem .5rem; }
}
</style>

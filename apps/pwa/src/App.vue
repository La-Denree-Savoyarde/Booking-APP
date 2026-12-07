<script setup lang="ts">
import { IonApp, IonContent, IonPage } from '@ionic/vue'
import { summarizeService } from '@booking/business'
import { demoService } from './demo'

const { pending, committedCovers } = summarizeService(demoService.reservations)
</script>

<template>
  <IonApp>
    <IonPage>
      <IonContent>
        <header class="top">
          <div class="inner">
            <span class="monogram" aria-hidden="true">LD</span>
            <strong>La Denrée Savoyarde</strong>
            <span class="label">Données fictives</span>
          </div>
        </header>

        <main class="inner">
          <p class="date">{{ demoService.date }}</p>
          <h1>Vue d’ensemble</h1>
          <dl class="stats" aria-label="Indicateurs du service">
            <div><dt>À valider</dt><dd>{{ pending.length }}</dd></div>
            <div><dt>Couverts pris</dt><dd>{{ committedCovers }}</dd></div>
            <div><dt>Disponibles</dt><dd>{{ demoService.capacity - committedCovers }}</dd></div>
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
            </section>
            <section aria-labelledby="capacity-title">
              <h2 id="capacity-title">Occupation du service</h2>
              <p>{{ committedCovers }} sur {{ demoService.capacity }} couverts · Salle et terrasse</p>
              <progress aria-labelledby="capacity-title" :value="committedCovers" :max="demoService.capacity" />
            </section>
          </div>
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
progress { width: 100%; accent-color: #006961; }
@media (max-width: 620px) {
  .columns { grid-template-columns: 1fr; }
  .stats { gap: .4rem; }
  .stats div { padding: .65rem .5rem; }
}
</style>

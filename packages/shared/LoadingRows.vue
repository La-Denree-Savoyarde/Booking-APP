<template>
  <div class="loading-rows" aria-hidden="true">
    <div v-for="n in 3" :key="n"><i></i><i></i><i></i></div>
  </div>
</template>
<style scoped>
.loading-rows {
  display: grid;
  gap: 1rem;
  margin-block: 1rem;
  color: inherit;
  opacity: 0.12;
}
.loading-rows div {
  display: grid;
  grid-template-columns: 3rem 1fr;
  align-items: center;
  gap: 0.25rem 0.8rem;
  mask-image: linear-gradient(110deg, #000 39%, #0004 50%, #000 61%);
  mask-size: 300% 100%;
  animation: shimmer 1.45s ease-in-out infinite;
}
.loading-rows i {
  background: currentColor;
  width: 75%;
  height: 0.8rem;
  border-radius: 0.5rem;
}
.loading-rows i:first-child {
  grid-row: span 2;
  width: 100%;
  height: 3rem;
}
.loading-rows i:last-child {
  width: 45%;
}
@keyframes shimmer {
  from {
    mask-position: 100% 0;
  }
  to {
    mask-position: 0 0;
  }
}
</style>

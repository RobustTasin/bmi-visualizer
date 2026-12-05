// Load each editable HTML section before starting the existing BMI app.
async function loadPageSections() {
  const includeSlots = [...document.querySelectorAll("[data-include]")];

  await Promise.all(includeSlots.map(async (slot) => {
    const response = await fetch(slot.dataset.include);
    if (!response.ok) {
      throw new Error(`Unable to load ${slot.dataset.include}: ${response.status}`);
    }
    slot.outerHTML = await response.text();
  }));

  window.dispatchEvent(new Event("bmiSectionsLoaded"));
}

loadPageSections().catch((error) => {
  console.error("Could not assemble BMI Spectrum sections:", error);
});

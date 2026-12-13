// Stand-ins for listings with no photo of their own, from Wikimedia Commons. They are not pictures of the business, so every place that
// shows one must label it "Representative photo" and print the credit (the licences require it). An uploaded photo replaces them.
export type Stock = { src: string; credit: string; source: string };
const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;
const shot = (name: string, credit: string, file: string): Stock => ({ src: `/stock/${name}.webp`, credit, source: commons(file) });

const STOCK: Record<string, Stock[]> = {
  homestays: [
    shot("homestays-1", "Timothy A. Gonsalves, CC BY-SA 4.0", "Gemoor_Khar_Youngzin_Gemur_Lahaul_Oct22_A7C_03448.jpg"),
    shot("homestays-2", "Mountainsoul07, CC BY 4.0", "Traditional_Jaunsari_House_in_Mohana_Village.jpg"),
    shot("homestays-3", "Microrao, CC BY-SA 4.0", "Homestay_interior.jpg"),
  ],
  taxi: [
    shot("taxi-1", "RaNK001, CC BY-SA 3.0", "Mahindra_Bolero_ZLX.jpg"),
    shot("taxi-2", "shankar s., CC BY 2.0", "Mahindra_Maxx_Festara_taxi_jeep_in_Sikkim.jpg"),
  ],
};

// the same listing always gets the same picture
export const stockPhoto = (category: string, id: number): Stock | null => STOCK[category]?.[id % STOCK[category].length] ?? null;

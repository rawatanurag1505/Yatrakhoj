// Stand-ins for listings with no photo of their own, from Wikimedia Commons. They are not pictures of the business, so every place that
// shows one must label it "Representative photo" and print the credit (the licences require it). An uploaded photo replaces them.
export type Stock = { src: string; credit: string; source: string };
const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;
const shot = (name: string, credit: string, file: string): Stock => ({ src: `/stock/${name}.webp`, credit, source: commons(file) });

const STOCK: Record<string, Stock[]> = {
  hotels: [
    shot("hotels-1", "Cedar Inn, CC BY-SA 4.0", "Premium_Suite.jpg"),
    shot("hotels-2", "ArjunChhibber01, CC BY-SA 4.0", "Room_view_from_hotel_drifters_in_old_manali.jpg"),
  ],
  camps: [
    shot("camps-1", "Photos Worldwide, CC0", "Camping_ground_on_Deoria_tal_in_Uttarakhand,_India.jpg"),
    shot("camps-2", "Arijit95jitu, CC BY-SA 4.0", "Brahmatal_camp_site.jpg"),
  ],
  "trek-operators": [
    shot("trek-operators-1", "Daniel Romanson, CC0", "Mysterious_Skeleton_Roopkund_Lake_Trek_route4.jpg"),
    shot("trek-operators-2", "Daniel Romanson, CC0", "Mysterious_Skeleton_Roopkund_Lake_Trek_route-7.jpg"),
  ],
  "local-guides": [
    shot("local-guides-1", "Vinayaraj, CC BY-SA 4.0", "Unidentified_plants_on_way_from_Gangria_to_Valley_of_Flowers_National_Park_-_during_LGFC_-_VOF_2019_(117).jpg"),
    shot("local-guides-2", "Rohit Gosain, CC BY-SA 4.0", "An_amazing_viewpoint_near_Binsar_temple.jpg"),
  ],
  restaurants: [
    shot("restaurants-1", "Vyacheslav Argenberg, CC BY 4.0", "Darjeeling,_India,_Indian_Thali_meal.jpg"),
    shot("restaurants-2", "Neil Satyam, CC BY-SA 3.0", "Daulat_Dhaba_enroute_Ghangaria_-_panoramio.jpg"),
  ],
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

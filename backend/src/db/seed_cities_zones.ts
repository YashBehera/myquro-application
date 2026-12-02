import "dotenv/config";
import { db } from "./db.js";
import { operatingCities, operatingZones } from "./schema/rider-onboarding.js";
import { sql } from "drizzle-orm";

async function main() {
  console.log("🌱 Seeding cities and zones...");
  try {
    // Clear existing data to avoid duplicates
    await db.execute(sql`TRUNCATE TABLE operating_zones CASCADE;`);
    await db.execute(sql`TRUNCATE TABLE operating_cities CASCADE;`);

    // Insert cities (Bokaro & Bhubaneswar only)
    const citiesToInsert = [
      { id: "city_bokaro", name: "Bokaro", state: "Jharkhand", isActive: true },
      { id: "city_bhubaneswar", name: "Bhubaneswar", state: "Odisha", isActive: true },
    ];

    for (const city of citiesToInsert) {
      await db.insert(operatingCities).values(city);
    }
    console.log("✅ Cities inserted!");

    // Insert zones (Sector 4 Bokaro & Baramunda Hotel Maharaja Bhubaneswar only)
    const zonesToInsert = [
      {
        id: "zone_bokaro_sector4",
        cityId: "city_bokaro",
        name: "Sector 4",
        distance: "0-5 km",
        minGuarantee: "₹4,000",
        weeklyEarnings: "Upto ₹6,000 weekly earnings",
        isBestZone: true,
        isOpen: true,
      },
      {
        id: "zone_bbsr_baramunda",
        cityId: "city_bhubaneswar",
        name: "Baramunda (Hotel Maharaja)",
        distance: "0-5 km",
        minGuarantee: "₹4,500",
        weeklyEarnings: "Upto ₹8,000 weekly earnings",
        isBestZone: true,
        isOpen: true,
      },
    ];

    for (const zone of zonesToInsert) {
      await db.insert(operatingZones).values(zone);
    }
    console.log("✅ Zones inserted!");

    console.log("🎉 Seeding completed successfully!");
    process.exit(0);
  } catch (error) {
    console.error("❌ Seeding failed:", error);
    process.exit(1);
  }
}

main();

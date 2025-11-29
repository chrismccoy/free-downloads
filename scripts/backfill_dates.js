require('dotenv').config();

const db = require('../utils/db');

const backfill = async () => {
    console.log('-----------------------------------------------------');
    console.log('Starting Date Backfill Operation');
    console.log('-----------------------------------------------------');

    try {
        const items = await db('items').select('id', 'name').orderBy('rowid', 'asc');

        console.log(`found ${items.length} items to update.`);

        const reversedItems = items.reverse();

        let successCount = 0;

        for (let i = 0; i < reversedItems.length; i++) {
            const item = reversedItems[i];

            const date = new Date();
            date.setDate(date.getDate() - i);

            await db('items')
                .where({ id: item.id })
                .update({
                    created_at: date,
                    updated_at: date
                });

            console.log(`[${i + 1}/${items.length}] Updated "${item.name}" -> ${date.toDateString()}`);
            successCount++;
        }

        console.log('-----------------------------------------------------');
        console.log(`Success! Backfilled ${successCount} items.`);
        console.log('-----------------------------------------------------');

    } catch (error) {
        console.error('BACKFILL FAILED:', error);
        process.exitCode = 1;
    } finally {
        await db.destroy();
    }
};

backfill();


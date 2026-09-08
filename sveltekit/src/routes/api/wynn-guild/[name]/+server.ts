export const config = {
	runtime: 'edge'
};

export async function GET({ params }: { params: { name: string } }) {
	const name = params.name;

	if (!name) {
		return new Response(JSON.stringify({ error: 'Missing guild name' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	const upstream = `https://api.wynncraft.com/v3/guild/${encodeURIComponent(name)}`;
	const response = await fetch(upstream, {
		headers: { 'User-Agent': 'WynnExtrasBuilder/1.0' }
	});

	return new Response(response.body, {
		status: response.status,
		headers: {
			'Content-Type': response.headers.get('Content-Type') || 'application/json',
			'Cache-Control': 's-maxage=30, stale-while-revalidate=60'
		}
	});
}

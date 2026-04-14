import { redirect } from 'next/navigation';

interface Props {
    params: Promise<{ id: string }>;
}

export default async function ListingRedirectPage({ params }: Props) {
    const { id } = await params;
    // Redirect to GoPocket Store listing page
    redirect(`https://www.gopocket.com.mx/listings/${id}`);
}

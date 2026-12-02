import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { getAccount, getBusinessOrNotFound } from "@/lib/dal";
import { qrTargetUrl } from "@/lib/links";
import { deleteBusiness, updateBusiness } from "@/app/dashboard/actions";
import { BusinessForm } from "@/components/dashboard/business-form";
import { DeleteBusinessForm } from "@/components/dashboard/delete-business-form";
import { PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

export const metadata: Metadata = { title: "Edit business" };

export default function EditBusinessPage({ params }: PageProps<"/dashboard/businesses/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton cards={0} />}>
      <EditBusiness params={params} />
    </Suspense>
  );
}

async function EditBusiness({ params }: { params: PageProps<"/dashboard/businesses/[id]">["params"] }) {
  const { id } = await params;
  const [account, business] = await Promise.all([getAccount(), getBusinessOrNotFound(id)]);

  return (
    <>
      <Link
        href={`/dashboard?b=${business.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-navy-500 hover:text-navy-950"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to dashboard
      </Link>
      <PageHeader
        title={business.name}
        description="Changes apply instantly. Printed QR codes keep working, so there's no need to reprint."
      />
      <BusinessForm
        mode="edit"
        action={updateBusiness.bind(null, business.id)}
        userId={account.user.id}
        business={business}
        canCustomize={Boolean(account.plan?.customQr)}
        previewUrl={qrTargetUrl(business.slug)}
      />

      <Card className="mt-10 border-red-200">
        <CardHeader
          className="border-red-100"
          title="Delete business"
          description="Permanently deletes this business, its analytics and its QR code. Printed codes will stop working."
        />
        <CardBody>
          <DeleteBusinessForm action={deleteBusiness.bind(null, business.id)} businessName={business.name} />
        </CardBody>
      </Card>
    </>
  );
}

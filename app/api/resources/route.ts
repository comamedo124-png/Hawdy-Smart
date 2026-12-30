import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function firstRow<T>(rows: unknown): T | undefined {
  if (!Array.isArray(rows)) return undefined;
  return rows[0] as T | undefined;
}
const writers=["owner","admin","manager","aquaculture_specialist"];
const num=(v:unknown)=>v===""||v==null?null:Number(v);
const textOrNull=(v:unknown,max=500)=>typeof v==="string"&&v.trim()?v.trim().slice(0,max):null;

export async function GET(request:NextRequest){
 const farmId=request.nextUrl.searchParams.get("farmId")||"";
 if(!farmId)return NextResponse.json({error:"farmId مطلوب"},{status:400});
 const access=await requireFarmAccess(farmId);
 if(!access)return NextResponse.json({error:"غير مصرح أو انتهت الجلسة"},{status:401});
 const sql=getDb();
 const [items,movements,expenses,sales]=await Promise.all([
  sql`SELECT id,name,category,unit,quantity,reorder_level,average_unit_cost_egp
    FROM inventory_items WHERE farm_id=${farmId} ORDER BY name`,
  sql`SELECT sm.id,sm.movement_type,sm.quantity,sm.unit_cost_egp,sm.reference,sm.moved_at,
    sm.notes,i.name AS item_name,i.unit FROM stock_movements sm JOIN inventory_items i ON i.id=sm.item_id
    WHERE i.farm_id=${farmId} ORDER BY sm.moved_at DESC LIMIT 30`,
  sql`SELECT id,expense_date,category,description,amount_egp,payment_method,notes
    FROM expenses WHERE farm_id=${farmId} ORDER BY expense_date DESC,created_at DESC LIMIT 50`,
  sql`SELECT id,sale_date,buyer_name,quantity_kg,unit_price_egp,total_amount_egp,notes
    FROM sales WHERE farm_id=${farmId} ORDER BY sale_date DESC,created_at DESC LIMIT 50`
 ]);
 return NextResponse.json({data:{items,movements,expenses,sales}});
}

export async function POST(request:NextRequest){
 const body=await request.json().catch(()=>null);
 const farmId=typeof body?.farmId==="string"?body.farmId:"";
 const type=body?.type;
 if(!farmId||!["item","movement","expense","sale"].includes(type))
  return NextResponse.json({error:"المزرعة ونوع العملية مطلوبان"},{status:400});
 const access=await requireFarmAccess(farmId,writers);
 if(!access)return NextResponse.json({error:"لا تملك صلاحية تنفيذ العملية"},{status:403});
 const sql=getDb();

 if(type==="item"){
  const name=typeof body.name==="string"?body.name.trim():"";
  const categories=["feed","fingerlings","medicine","disinfectant","fuel","spare_parts","other"];
  const category=body.category;
  const unit=typeof body.unit==="string"?body.unit.trim():"";
  const reorder=num(body.reorderLevel);
  if(!name||name.length>120||!categories.includes(category)||!unit||unit.length>30||reorder===null||!Number.isFinite(reorder)||reorder<0)
   return NextResponse.json({error:"راجع اسم الصنف والتصنيف والوحدة وحد إعادة الطلب"},{status:400});
  try{
   const rows=await sql`INSERT INTO inventory_items(farm_id,name,category,unit,reorder_level)
    VALUES(${farmId},${name},${category},${unit},${reorder})
    RETURNING id,name,category,unit,quantity,reorder_level,average_unit_cost_egp`;
   return NextResponse.json({data:firstRow(rows)},{status:201});
  }catch{return NextResponse.json({error:"الصنف موجود بالفعل أو تعذر حفظه"},{status:409})}
 }

 if(type==="movement"){
  const itemId=typeof body.itemId==="string"?body.itemId:"";
  const movementType=body.movementType;
  const quantity=num(body.quantity);
  const cost=num(body.unitCostEgp);
  if(!itemId||!["in","out"].includes(movementType)||quantity===null||!Number.isFinite(quantity)||quantity<=0||
    (cost!==null&&(!Number.isFinite(cost)||cost<0))||(movementType==="in"&&cost===null))
   return NextResponse.json({error:"راجع الصنف ونوع الحركة والكمية والتكلفة"},{status:400});
  const rows=await sql`WITH changed AS (
    UPDATE inventory_items SET
      average_unit_cost_egp=CASE WHEN ${movementType}='in' THEN
        CASE WHEN quantity+${quantity}>0 THEN
          (COALESCE(average_unit_cost_egp,0)*quantity+${cost}*${quantity})/(quantity+${quantity})
        ELSE ${cost} END
        ELSE average_unit_cost_egp END,
      quantity=CASE WHEN ${movementType}='in' THEN quantity+${quantity} ELSE quantity-${quantity} END,
      updated_at=now()
    WHERE id=${itemId} AND farm_id=${farmId}
      AND (${movementType}='in' OR quantity>=${quantity})
    RETURNING id,quantity,unit,average_unit_cost_egp
   ), logged AS (
    INSERT INTO stock_movements(item_id,movement_type,quantity,unit_cost_egp,reference,notes)
    SELECT id,${movementType},${quantity},${cost},${textOrNull(body.reference,120)},${textOrNull(body.notes,1000)}
    FROM changed RETURNING id,item_id,movement_type,quantity,moved_at
   )
   SELECT logged.*,changed.quantity AS balance,changed.unit
   FROM logged JOIN changed ON changed.id=logged.item_id`;
  if(!firstRow(rows))return NextResponse.json({error:"الصنف غير موجود بالمزرعة أو الرصيد غير كافٍ"},{status:409});
  return NextResponse.json({data:firstRow(rows)},{status:201});
 }

 if(type==="expense"){
  const description=typeof body.description==="string"?body.description.trim():"";
  const category=typeof body.category==="string"?body.category.trim():"";
  const amount=num(body.amountEgp);
  const pondId=textOrNull(body.pondId,80),cycleId=textOrNull(body.cycleId,80);
  if(!description||description.length>180||!category||category.length>80||amount===null||!Number.isFinite(amount)||amount<=0)
   return NextResponse.json({error:"راجع وصف المصروف وتصنيفه وقيمته"},{status:400});
  const rows=await sql`INSERT INTO expenses(farm_id,pond_id,cycle_id,category,description,amount_egp,expense_date,payment_method,notes)
   SELECT f.id,
    CASE WHEN ${pondId}::uuid IS NULL THEN NULL ELSE p.id END,
    CASE WHEN ${cycleId}::uuid IS NULL THEN NULL ELSE c.id END,
    ${category},${description},${amount},COALESCE(${body.expenseDate||null}::date,CURRENT_DATE),
    ${textOrNull(body.paymentMethod,60)},${textOrNull(body.notes,1000)}
   FROM farms f
   LEFT JOIN ponds p ON p.id=${pondId}::uuid AND p.farm_id=f.id
   LEFT JOIN production_cycles c ON c.id=${cycleId}::uuid AND EXISTS (SELECT 1 FROM ponds cp WHERE cp.id=c.pond_id AND cp.farm_id=f.id)
   WHERE f.id=${farmId} AND (${pondId}::uuid IS NULL OR p.id IS NOT NULL)
    AND (${cycleId}::uuid IS NULL OR c.id IS NOT NULL)
   RETURNING id,expense_date,category,description,amount_egp`;
  if(!firstRow(rows))return NextResponse.json({error:"الحوض أو الدورة المحددة لا تتبع هذه المزرعة"},{status:400});
  return NextResponse.json({data:firstRow(rows)},{status:201});
 }

 const quantity=num(body.quantityKg),price=num(body.unitPriceEgp);
 const cycleId=textOrNull(body.cycleId,80);
 if(quantity===null||!Number.isFinite(quantity)||quantity<=0||price===null||!Number.isFinite(price)||price<0)
  return NextResponse.json({error:"راجع كمية البيع وسعر الكيلو"},{status:400});
 const rows=await sql`INSERT INTO sales(farm_id,cycle_id,buyer_name,quantity_kg,unit_price_egp,sale_date,notes)
  SELECT f.id,CASE WHEN ${cycleId}::uuid IS NULL THEN NULL ELSE c.id END,
   ${textOrNull(body.buyerName,120)},${quantity},${price},COALESCE(${body.saleDate||null}::date,CURRENT_DATE),${textOrNull(body.notes,1000)}
  FROM farms f LEFT JOIN production_cycles c ON c.id=${cycleId}::uuid
  LEFT JOIN ponds p ON p.id=c.pond_id AND p.farm_id=f.id
  WHERE f.id=${farmId} AND (${cycleId}::uuid IS NULL OR p.id IS NOT NULL)
  RETURNING id,sale_date,buyer_name,quantity_kg,unit_price_egp,total_amount_egp`;
 if(!firstRow(rows))return NextResponse.json({error:"دورة التربية المحددة لا تتبع هذه المزرعة"},{status:400});
 return NextResponse.json({data:firstRow(rows)},{status:201});
}

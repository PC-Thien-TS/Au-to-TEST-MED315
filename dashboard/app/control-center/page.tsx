import { ControlCenter } from "@/components/control-center";
import { getBranchMetadata, getControlCenterMetadata, getProfileMetadata } from "@/lib/control-center/metadata";

export default function ControlCenterPage() {
  return <ControlCenter tests={getControlCenterMetadata()} profiles={getProfileMetadata()} branches={getBranchMetadata()} />;
}

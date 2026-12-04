package com.grammind.repo;

import com.grammind.domain.Listing;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ListingRepository extends JpaRepository<Listing, String> {

    Optional<Listing> findByOwner(String owner);

    @Query("select l from Listing l where l.owner <> :owner and l.status = 'APPROVED' order by l.demo asc, l.updated desc")
    List<Listing> findOthers(@Param("owner") String owner);

    @Modifying
    @Query("delete from Listing l where l.owner = :owner and l.demo = false")
    int deleteByOwnerNotDemo(@Param("owner") String owner);
}
